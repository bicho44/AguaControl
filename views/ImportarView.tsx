import React, { useState, useMemo } from 'react';
import { Upload, Info } from 'lucide-react';
import { Card, Button, Select } from '../src/shared/ui';
import dv from '../src/shared/ui/DataView.module.css';
import {
  Cliente,
  Remito,
  TipoFacturacion,
  TipoTelefono,
  EstadoCliente,
  EstadoProducto,
  TipoProducto,
  Producto,
  Sucursal,
} from '../types';
import { useNotification } from '../context/NotificationContext';

interface ImportarViewProps {
  clientes: Cliente[];
  remitos: Remito[];
  productos?: Producto[];
  addMultipleClientes: (clientes: Cliente[]) => Promise<void>;
  deleteAllClientes: () => Promise<void>;
}

type Step = 'upload' | 'mapping';

const ImportarView: React.FC<ImportarViewProps> = ({
  productos = [],
  addMultipleClientes,
  deleteAllClientes,
}) => {
  const [currentStep, setCurrentStep] = useState<Step>('upload');
  const [fileData, setFileData] = useState<{ headers: string[]; rows: any[] } | null>(null);
  const [ivaMapping, setIvaMapping] = useState<Record<string, TipoFacturacion>>({});
  const [productMapping, setProductMapping] = useState<Record<string, string>>({});
  const [isReplacing, setIsReplacing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const { showNotification } = useNotification();

  const activeProducts = useMemo(
    () => (productos || []).filter((p) => p.estado === undefined || p.estado === EstadoProducto.ACTIVO),
    [productos]
  );

  const parseCSV = (csvText: string): string[][] => {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;
    for (let i = 0; i < csvText.length; i++) {
      const char = csvText[i];
      const nextChar = csvText[i + 1];
      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if ((char === '\r' || char === '\n') && !inQuotes) {
        currentRow.push(currentCell.trim());
        if (currentRow.length > 0 && currentRow.some((c) => c !== '')) rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        if (char === '\r' && nextChar === '\n') i++;
      } else {
        currentCell += char;
      }
    }
    if (currentCell || (currentRow.length > 0 && currentRow.some((c) => c !== ''))) {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
    }
    return rows;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const rows = parseCSV(text);
        const rawHeaders = rows.shift();
        if (!rawHeaders) throw new Error('Archivo vacío');

        const headers = rawHeaders.map((h) => h.toLowerCase().trim());
        const dataRows = rows
          .filter((row) => row.length > 0 && row.some((cell) => cell.trim() !== ''))
          .map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] || ''])));

        if (dataRows.length === 0) throw new Error('No se encontraron datos válidos.');
        setFileData({ headers, rows: dataRows });

        const ivaCol = headers.find((h) => h.includes('cond_iva'));
        if (ivaCol) {
          const uniqueIva = [...new Set(dataRows.map((r) => r[ivaCol]).filter(Boolean))];
          const initialIvaMap: Record<string, TipoFacturacion> = {};
          uniqueIva.forEach((val) => {
            const v = val.toLowerCase();
            if (v.includes('ins') || v.includes('ri')) initialIvaMap[val] = TipoFacturacion.RESPONSABLE_INSCRIPTO;
            else if (v.includes('mono')) initialIvaMap[val] = TipoFacturacion.MONOTRIBUTO;
            else if (v.includes('exe')) initialIvaMap[val] = TipoFacturacion.EXENTO;
            else initialIvaMap[val] = TipoFacturacion.CONSUMIDOR_FINAL;
          });
          setIvaMapping(initialIvaMap);
        }

        const initialProdMap: Record<string, string> = {};
        headers.forEach((h) => {
          if (h.startsWith('cant_')) {
            if (h.includes('20')) initialProdMap[h] = activeProducts.find((p) => p.nombre.includes('20'))?.id || '';
            else if (h.includes('12')) initialProdMap[h] = activeProducts.find((p) => p.nombre.includes('12'))?.id || '';
            else if (h.includes('fcp')) initialProdMap[h] = activeProducts.find((p) => p.tipo === TipoProducto.EQUIPO)?.id || '';
          }
        });
        setProductMapping(initialProdMap);
        setCurrentStep('mapping');
      } catch (err: any) {
        showNotification(`Error: ${err.message}`, 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleExecuteImport = async () => {
    if (!fileData) return;
    setIsProcessing(true);
    try {
      if (isReplacing) {
        showNotification('Limpiando base de datos...', 'success');
        await deleteAllClientes();
      }

      const clientGroups = new Map<string, any[]>();
      fileData.rows.forEach((row) => {
        const madreId = (row.codigo_madre || row.codigo || '').toString().trim();
        if (!madreId) return;
        if (!clientGroups.has(madreId)) clientGroups.set(madreId, []);
        clientGroups.get(madreId)!.push(row);
      });

      const finalClientes: any[] = [];
      clientGroups.forEach((branchRows, madreId) => {
        const mainRow = branchRows.find((r) => r.codigo === madreId) || branchRows[0];
        const sucursales: Sucursal[] = branchRows.map((r) => ({
          id: r.codigo.toString(),
          nombre: branchRows.length > 1 ? r.nombre || `Sucursal ${r.codigo}` : 'Principal',
          direccion: `${r.direccion || ''} ${r.localidad || ''}`.trim(),
        }));

        const initialStocks: any[] = [];
        branchRows.forEach((r) => {
          Object.entries(productMapping).forEach(([col, pId]) => {
            const qty = Number(r[col]);
            if (pId && !isNaN(qty) && qty > 0) {
              initialStocks.push({ productoId: pId, cantidad: qty, sucursalId: r.codigo.toString() });
            }
          });
        });

        finalClientes.push({
          id: madreId,
          nombre: mainRow.nombre || 'Sin Nombre',
          nombreFiscal: mainRow.nombrefiscal || undefined,
          estado: EstadoCliente.ACTIVO,
          cuit: mainRow.cuit || '',
          tipoFacturacion: ivaMapping[mainRow.cond_iva] || TipoFacturacion.CONSUMIDOR_FINAL,
          tieneCuentaCorriente: (mainRow.cond_pago || '').toLowerCase().includes('cta') || false,
          telefonos: [
            ...(mainRow.telefono ? [{ tipo: TipoTelefono.LOCAL, numero: mainRow.telefono }] : []),
            ...(mainRow['te. movil'] ? [{ tipo: TipoTelefono.CEL, numero: mainRow['te. movil'] }] : []),
          ],
          emails: mainRow.email ? [mainRow.email] : [],
          sucursales,
          stockInicial: initialStocks,
        });
      });

      await addMultipleClientes(finalClientes);
      showNotification(`¡Éxito! ${finalClientes.length} clientes procesados.`, 'success');
      setCurrentStep('upload');
      setFileData(null);
    } catch (err: any) {
      showNotification(`Error: ${err.message}`, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <section className={dv.container} aria-label="Asistente de importación">
      {currentStep === 'upload' && (
        <Card title="Paso 1: Seleccionar archivo CSV">
          <div className={dv.form}>
            <div className={`${dv.banner} ${dv.bannerInfo}`}>
              <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
              <span className={dv.mono}>
                Columnas esperadas: Codigo, Nombre, Direccion, Localidad, Cant_B20, Cant_B12, Cant_FCP, Codigo_Madre, CUIT, COND_IVA, COND_PAGO
              </span>
            </div>

            <label
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 'var(--space-2)',
                minHeight: '11rem',
                padding: 'var(--space-6)',
                border: '1px dashed var(--color-border-strong)',
                borderRadius: 'var(--radius-lg)',
                backgroundColor: 'var(--color-surface-muted)',
                cursor: 'pointer',
                textAlign: 'center',
                color: 'var(--color-text-muted)',
              }}
            >
              <Upload size={24} aria-hidden="true" />
              <span className={dv.primaryCell}>Seleccionar archivo CSV</span>
              <span className={dv.mutedCell}>Formato UTF-8 separado por comas</span>
              <input
                type="file"
                accept=".csv"
                onChange={handleFileChange}
                style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
              />
            </label>
          </div>
        </Card>
      )}

      {currentStep === 'mapping' && (
        <div className={dv.container}>
          <div className={dv.grid2}>
            <Card title="Mapeo de condición IVA">
              <div className={dv.form}>
                {Object.keys(ivaMapping).map((val) => (
                  <Select
                    key={val}
                    label={val}
                    value={ivaMapping[val]}
                    onChange={(e) => setIvaMapping({ ...ivaMapping, [val]: e.target.value as TipoFacturacion })}
                    options={Object.values(TipoFacturacion).map((v) => ({ value: v, label: v }))}
                  />
                ))}
              </div>
            </Card>

            <Card title="Mapeo de productos">
              <div className={dv.form}>
                {Object.keys(productMapping).map((col) => (
                  <Select
                    key={col}
                    label={`Columna: ${col}`}
                    value={productMapping[col]}
                    onChange={(e) => setProductMapping({ ...productMapping, [col]: e.target.value })}
                    options={[
                      { value: '', label: '-- Ignorar --' },
                      ...activeProducts.map((p) => ({ value: p.id, label: p.nombre })),
                    ]}
                  />
                ))}
              </div>
            </Card>
          </div>

          <Card title="Finalizar importación">
            <div className={dv.form}>
              <div className={dv.toolbar}>
                <span className={dv.primaryCell}>Modo de importación</span>
                <div className={dv.segmented} role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isReplacing}
                    onClick={() => setIsReplacing(false)}
                    className={`${dv.segButton} ${!isReplacing ? dv.segButtonActive : ''}`.trim()}
                  >
                    Sumar
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isReplacing}
                    onClick={() => setIsReplacing(true)}
                    className={`${dv.segButton} ${isReplacing ? dv.segButtonActive : ''}`.trim()}
                    style={isReplacing ? { color: 'var(--color-danger)', backgroundColor: 'rgba(220,38,38,0.12)' } : undefined}
                  >
                    Reemplazar todo
                  </button>
                </div>
              </div>

              <div className={dv.formFooter}>
                <Button variant="secondary" onClick={() => setCurrentStep('upload')}>
                  Volver
                </Button>
                <Button onClick={handleExecuteImport} disabled={isProcessing}>
                  {isProcessing ? 'Importando...' : 'Iniciar importación'}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </section>
  );
};

export default ImportarView;
