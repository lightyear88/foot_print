import { useState, useCallback, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import api from '../api/client';
import toast from 'react-hot-toast';
import { Upload, Download, FileJson, FileText, MapPin, CheckCircle2, ArrowUpRight, Loader2 } from 'lucide-react';
import PageShell from '../components/PageShell';
import Button from '../components/ui/Button';
import { FormError } from '../components/ui/Field';

const FORMATS = [
  { format: 'geojson', icon: FileJson, name: 'GeoJSON', desc: '用于 GIS 工具与地理数据交换' },
  { format: 'csv', icon: FileText, name: 'CSV', desc: '用于表格查看与数据整理' },
  { format: 'kml', icon: MapPin, name: 'KML', desc: '用于 Google Earth 等地图应用' },
];
const EXPORT_TYPES = [{ key: 'all', label: '全部数据' }, { key: 'markers', label: '仅标记点' }, { key: 'regions', label: '仅行政区' }];
export default function ImportExport() {
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ markers_added?: number } | null>(null);
  const [parseRegions, setParseRegions] = useState(false);
  const [error, setError] = useState('');
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState<string | null>(null);
  const [filename, setFilename] = useState('');
  const importLock = useRef(false);
  const exportLock = useRef(false);

  const onDrop = useCallback(async (files: File[]) => {
    if (!files.length || importLock.current) return;
    importLock.current = true;
    const file = files[0];
    setImporting(true); setError(''); setImportResult(null); setFilename(file.name);
    try {
      const content = await file.text();
      const ext = file.name.split('.').pop()?.toLowerCase();
      const formats: Record<string, string> = { geojson: 'geojson', json: 'geojson', kml: 'kml', gpx: 'gpx' };
      const res = await api.post('/io/import', { format: formats[ext || ''] || 'geojson', content, parse_to_regions: parseRegions });
      setImportResult(res.data);
      toast.success(`导入完成：${res.data.markers_added || 0} 个标记点`);
    } catch (err: any) { setError(err.response?.data?.detail || '导入失败，请检查文件格式后重试。'); }
    finally { importLock.current = false; setImporting(false); }
  }, [parseRegions]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, disabled: importing,
    onDropRejected: () => setError('请选择一个 GeoJSON、KML 或 GPX 文件。'),
    accept: { 'application/geo+json': ['.geojson', '.json'], 'application/vnd.google-earth.kml+xml': ['.kml'], 'application/gpx+xml': ['.gpx'] },
    maxFiles: 1,
  });
  const handleExport = async (format: string, exportType: string) => {
    if (exportLock.current) return;
    exportLock.current = true;
    setExporting(`${format}-${exportType}`); setExportError('');
    try {
      const res = await api.post('/io/export', { format, export_type: exportType }, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url; a.download = `footprint_export.${format}`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success('导出文件已准备好');
    } catch { setExportError('导出失败，请稍后重试。'); }
    finally { exportLock.current = false; setExporting(null); }
  };

  return <PageShell icon={<Upload className="w-5 h-5" />} title="导入导出" description="带上过去的足迹，也为下一段旅程做好备份">
    <div className="space-y-6">
      <section className="fp-card p-5 sm:p-6 fp-page-in">
        <div className="flex items-center justify-between gap-3 mb-5"><div><h2 className="fp-section-title">导入足迹</h2><p className="fp-hint">从已有的地图数据中，找回走过的地方。</p></div><span className="fp-badge">GeoJSON / KML / GPX</span></div>
        <div {...getRootProps({ role: 'button', 'aria-label': '选择足迹文件', 'aria-disabled': importing })} className={`border border-dashed rounded-xl p-8 sm:p-10 text-center fp-press ${importing ? 'cursor-wait bg-slate-50' : 'cursor-pointer'} ${isDragActive ? 'border-indigo-400 bg-indigo-50' : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'}`}>
          <input {...getInputProps()} aria-label="足迹文件" />
          <div className="fp-icon-tile mx-auto mb-4">{importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}</div>
          <p className="text-sm font-medium">{importing ? '正在导入，请稍候…' : isDragActive ? '松开文件，开始导入' : '拖拽文件到这里，或点击选择'}</p>
          <p className="fp-hint">{importing ? filename : '每次导入一个文件，支持 .geojson、.json、.kml、.gpx'}</p>
        </div>
        <label className="mt-5 flex items-start gap-2.5 cursor-pointer text-[13px] text-slate-600"><input type="checkbox" id="parseRegions" checked={parseRegions} disabled={importing} onChange={e => setParseRegions(e.target.checked)} className="mt-1 accent-indigo-600" /><span>轨迹解析为行政区足迹<span className="block text-xs text-slate-500 mt-1">导入时，同时识别轨迹经过的行政区域。</span></span></label>
        <div className="mt-4" aria-live="polite">
          <FormError>{error}</FormError>
          {importing && <span role="status" className="sr-only">正在导入 {filename}</span>}
          {importResult && <div className="fp-alert fp-alert-success fp-page-in" role="status"><CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" /><div><p className="font-medium">导入完成 · {importResult.markers_added || 0} 个标记点</p><p className="text-xs mt-1 break-all">{filename}</p></div></div>}
        </div>
      </section>
      <section className="fp-card p-5 sm:p-6">
        <div className="flex items-center gap-2 mb-1"><Download className="w-4 h-4 text-slate-500" /><h2 className="fp-section-title">导出与备份</h2></div>
        <p className="fp-hint mb-5">选择适合你的格式，保留一份完整的旅行记录。</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">{FORMATS.map((fmt, i) => <div key={fmt.format} className="fp-card fp-hover-card fp-item-in p-4" style={{ ['--i' as string]: i }}>
          <div className="flex justify-between items-center mb-4"><fmt.icon className="w-5 h-5 text-slate-500" /><ArrowUpRight className="w-3.5 h-3.5 text-slate-400" /></div>
          <h3 className="text-sm font-semibold">{fmt.name}</h3><p className="text-xs text-slate-500 mt-1 mb-4 min-h-[36px]">{fmt.desc}</p>
          <div className="space-y-2">{EXPORT_TYPES.map(t => <Button key={t.key} className="w-full !justify-start" size="sm" disabled={exporting !== null} loading={exporting === `${fmt.format}-${t.key}`} onClick={() => handleExport(fmt.format, t.key)}>{t.label}</Button>)}</div>
        </div>)}</div>
        <div className="mt-4"><FormError>{exportError}</FormError></div>
      </section>
    </div>
  </PageShell>;
}
