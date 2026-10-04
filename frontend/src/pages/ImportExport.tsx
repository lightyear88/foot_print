import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import api from '../api/client';
import toast from 'react-hot-toast';
import { Upload, Download, FileJson, FileText, MapPin } from 'lucide-react';

export default function ImportExport() {
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const [parseRegions, setParseRegions] = useState(false);

  const onDrop = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    const file = files[0];
    setImporting(true);
    setImportResult(null);

    try {
      const content = await file.text();
      const ext = file.name.split('.').pop()?.toLowerCase();
      const formatMap: Record<string, string> = { geojson: 'geojson', json: 'geojson', kml: 'kml', gpx: 'gpx' };
      const format = formatMap[ext || ''] || 'geojson';

      const res = await api.post('/io/import', { format, content, parse_to_regions: parseRegions });
      setImportResult(res.data);
      toast.success(`导入完成：${res.data.markers_added || 0} 个标记点`);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || '导入失败');
    } finally {
      setImporting(false);
    }
  }, [parseRegions]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/geo+json': ['.geojson', '.json'], 'application/vnd.google-earth.kml+xml': ['.kml'], 'application/gpx+xml': ['.gpx'] },
    maxFiles: 1,
  });

  const handleExport = async (format: string, exportType: string) => {
    try {
      const res = await api.post('/io/export', { format, export_type: exportType }, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `footprint_export.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('导出成功');
    } catch (err: any) {
      toast.error('导出失败');
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <h1 className="text-xl font-bold text-gray-800">导入导出</h1>

      {/* 导入 */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <Upload className="w-4 h-4 text-blue-500" /> 导入足迹数据
        </h2>
        <div {...getRootProps()} className={`
          border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all
          ${isDragActive ? 'border-blue-400 bg-blue-50' : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'}
        `}>
          <input {...getInputProps()} />
          <Upload className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-sm text-gray-500">拖拽文件到此处，或点击选择文件</p>
          <p className="text-xs text-gray-400 mt-1">支持 GeoJSON、KML、GPX 格式</p>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <input type="checkbox" id="parseRegions" checked={parseRegions} onChange={e => setParseRegions(e.target.checked)}
            className="rounded" />
          <label htmlFor="parseRegions" className="text-sm text-gray-600">轨迹解析为行政区足迹</label>
        </div>

        {importing && <p className="mt-3 text-sm text-blue-600">正在导入...</p>}
        {importResult && (
          <div className="mt-3 p-3 bg-green-50 rounded-lg text-sm text-green-700">
            导入成功：{importResult.markers_added || 0} 个标记点
          </div>
        )}
      </div>

      {/* 导出 */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <Download className="w-4 h-4 text-green-500" /> 导出足迹数据
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { format: 'geojson', icon: FileJson, name: 'GeoJSON', desc: '地理数据标准格式', types: [
              { key: 'all', label: '全部数据' },
              { key: 'markers', label: '仅标记点' },
              { key: 'regions', label: '仅行政区' },
            ]},
            { format: 'csv', icon: FileText, name: 'CSV', desc: '表格数据格式', types: [
              { key: 'all', label: '全部数据' },
              { key: 'markers', label: '仅标记点' },
              { key: 'regions', label: '仅行政区' },
            ]},
            { format: 'kml', icon: MapPin, name: 'KML', desc: 'Google Earth 格式', types: [
              { key: 'all', label: '全部数据' },
              { key: 'markers', label: '仅标记点' },
              { key: 'regions', label: '仅行政区' },
            ]},
          ].map(fmt => (
            <div key={fmt.format} className="border border-gray-200 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <fmt.icon className="w-5 h-5 text-gray-400" />
                <div>
                  <span className="font-medium text-sm text-gray-800">{fmt.name}</span>
                  <p className="text-xs text-gray-400">{fmt.desc}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {fmt.types.map(t => (
                  <button key={t.key} onClick={() => handleExport(fmt.format, t.key)}
                    className="px-2.5 py-1.5 bg-gray-50 hover:bg-blue-50 hover:text-blue-600 rounded-lg text-xs text-gray-600 transition-all">
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
