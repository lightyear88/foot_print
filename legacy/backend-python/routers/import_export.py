"""导入导出路由"""
import json
import xml.etree.ElementTree as ET
from io import StringIO
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from database import get_db
from models import Marker, Region, User
from schemas import ImportData, ExportRequest
from auth import get_current_user

router = APIRouter(prefix="/api/io", tags=["导入导出"])


@router.post("/import")
def import_data(
    data: ImportData,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """导入数据（GeoJSON, KML, GPX）"""
    try:
        if data.format == "geojson":
            result = _import_geojson(data.content, current_user.id, data.parse_to_regions, db)
        elif data.format == "kml":
            result = _import_kml(data.content, current_user.id, data.parse_to_regions, db)
        elif data.format == "gpx":
            result = _import_gpx(data.content, current_user.id, db)
        else:
            raise HTTPException(status_code=400, detail="不支持的格式")

        db.commit()
        return result
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"导入失败: {str(e)}")


def _import_geojson(content: str, user_id: int, parse_regions: bool, db: Session) -> dict:
    """导入 GeoJSON"""
    geojson = json.loads(content)
    markers_added = 0

    features = geojson.get("features", [])
    if not features and geojson.get("type") == "Feature":
        features = [geojson]

    for feature in features:
        geom = feature.get("geometry", {})
        props = feature.get("properties", {})

        coords = _extract_coords(geom)
        if coords and geom.get("type") == "Point":
            marker = Marker(
                user_id=user_id,
                name=props.get("name", "导入点"),
                latitude=coords[1],
                longitude=coords[0],
                description=props.get("description", ""),
                tags=props.get("tags", []),
                visit_date=props.get("visit_date", ""),
            )
            db.add(marker)
            markers_added += 1

    return {"markers_added": markers_added, "regions_added": 0}


def _import_kml(content: str, user_id: int, parse_regions: bool, db: Session) -> dict:
    """导入 KML"""
    ns = {"kml": "http://www.opengis.net/kml/2.2"}
    root = ET.fromstring(content)
    markers_added = 0

    for placemark in root.iter("{http://www.opengis.net/kml/2.2}Placemark"):
        name = placemark.find("kml:name", ns)
        desc = placemark.find("kml:description", ns)
        point = placemark.find(".//kml:Point/kml:coordinates", ns)

        if point is not None:
            coords = point.text.strip().split(",")
            if len(coords) >= 2:
                marker = Marker(
                    user_id=user_id,
                    name=name.text if name is not None else "导入点",
                    latitude=float(coords[1]),
                    longitude=float(coords[0]),
                    description=desc.text if desc is not None else "",
                    tags=[],
                    visit_date="",
                )
                db.add(marker)
                markers_added += 1

    return {"markers_added": markers_added, "regions_added": 0}


def _import_gpx(content: str, user_id: int, db: Session) -> dict:
    """导入 GPX"""
    ns = {"gpx": "http://www.topografix.com/GPX/1/1"}
    root = ET.fromstring(content)
    markers_added = 0

    for wpt in root.iter("{http://www.topografix.com/GPX/1/1}wpt"):
        lat = wpt.get("lat")
        lon = wpt.get("lon")
        name_el = wpt.find("gpx:name", ns)
        desc_el = wpt.find("gpx:desc", ns)

        if lat and lon:
            marker = Marker(
                user_id=user_id,
                name=name_el.text if name_el is not None else "导入点",
                latitude=float(lat),
                longitude=float(lon),
                description=desc_el.text if desc_el is not None else "",
                tags=[],
                visit_date="",
            )
            db.add(marker)
            markers_added += 1

    return {"markers_added": markers_added, "regions_added": 0}


def _extract_coords(geometry: dict) -> list:
    """从 Geometry 提取坐标（取第一个点）"""
    geom_type = geometry.get("type", "")
    coords = geometry.get("coordinates", [])

    if geom_type == "Point":
        return coords
    elif geom_type == "MultiPoint":
        return coords[0] if coords else None
    elif geom_type == "LineString":
        return coords[0] if coords else None
    elif geom_type == "Polygon":
        return coords[0][0] if coords and coords[0] else None
    return None


@router.post("/export")
def export_data(
    data: ExportRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """导出数据"""
    if data.format == "geojson":
        content = _export_geojson(current_user.id, data.export_type, db)
        media_type = "application/geo+json"
        filename = f"footprint_{current_user.id}.geojson"
    elif data.format == "csv":
        content = _export_csv(current_user.id, data.export_type, db)
        media_type = "text/csv; charset=utf-8"
        filename = f"footprint_{current_user.id}.csv"
    elif data.format == "kml":
        content = _export_kml(current_user.id, data.export_type, db)
        media_type = "application/vnd.google-earth.kml+xml"
        filename = f"footprint_{current_user.id}.kml"
    else:
        raise HTTPException(status_code=400, detail="不支持的导出格式")

    return StreamingResponse(
        StringIO(content),
        media_type=media_type,
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


def _export_geojson(user_id: int, export_type: str, db: Session) -> str:
    """导出为 GeoJSON"""
    features = []

    if export_type in ("all", "markers"):
        markers = db.query(Marker).filter(Marker.user_id == user_id).all()
        for m in markers:
            features.append({
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [m.longitude, m.latitude]},
                "properties": {
                    "name": m.name,
                    "description": m.description,
                    "tags": m.tags,
                    "visit_date": m.visit_date,
                    "icon_type": m.icon_type,
                }
            })

    geojson = {"type": "FeatureCollection", "features": features}
    return json.dumps(geojson, ensure_ascii=False, indent=2)


def _export_csv(user_id: int, export_type: str, db: Session) -> str:
    """导出为 CSV"""
    import csv
    output = StringIO()
    writer = csv.writer(output)

    if export_type in ("all", "markers"):
        writer.writerow(["名称", "纬度", "经度", "描述", "标签", "访问日期", "图标类型"])
        markers = db.query(Marker).filter(Marker.user_id == user_id).all()
        for m in markers:
            writer.writerow([
                m.name, m.latitude, m.longitude, m.description,
                ",".join(m.tags or []), m.visit_date, m.icon_type
            ])

    return output.getvalue()


def _export_kml(user_id: int, export_type: str, db: Session) -> str:
    """导出为 KML"""
    kml_parts = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<kml xmlns="http://www.opengis.net/kml/2.2">',
        '<Document>',
        '<name>足迹导出</name>',
    ]

    if export_type in ("all", "markers"):
        markers = db.query(Marker).filter(Marker.user_id == user_id).all()
        for m in markers:
            kml_parts.append('<Placemark>')
            kml_parts.append(f'<name>{_escape_xml(m.name)}</name>')
            if m.description:
                kml_parts.append(f'<description>{_escape_xml(m.description)}</description>')
            kml_parts.append(f'<Point><coordinates>{m.longitude},{m.latitude}</coordinates></Point>')
            kml_parts.append('</Placemark>')

    kml_parts.append('</Document>')
    kml_parts.append('</kml>')
    return "\n".join(kml_parts)


def _escape_xml(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
