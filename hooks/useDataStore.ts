import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import { db } from '../firebase/config';
import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  onSnapshot, 
  getDocs,
  writeBatch,
  setDoc,
  query,
  where,
  orderBy,
  limit,
  increment
} from 'firebase/firestore';
import { 
  Cliente, 
  Remito, 
  Producto, 
  Usuario, 
  RegistroPago, 
  Gasto, 
  VentaVendedor, 
  Factura, 
  EmpresaSettings, 
  Contrato, 
  Servicio, 
  PlanillaDiaria,
  Rol,
  EstadoFactura,
  EstadoPlanilla,
  PagoDetalle,
  MetodoPago,
  EstadoCliente,
  EstadoProducto,
  EstadoServicio,
  Sucursal,
  DiaSemana,
  LogEntry,
  LogLevel,
  CausaRecambio,
  Recambio,
  MovimientoStockPlanta,
  CierrePlanta,
  Proveedor,
  FacturaProveedor,
  PagoProveedor,
  EstadoFacturaProveedor
} from '../types';
import { 
  Preforma, 
  Molde, 
  ProduccionSoplado, 
  EntregaSoplado,
  InsumoSoplado
} from '../plugins/soplado/types';
import { 
    calculateInsumoStockUpdates, 
    calculateInsumoStockReversions,
    calculateProduccionSubmits,
    calculateProduccionReversions,
    calculateEntregaMoldeUpdates,
    calculateEntregaMoldeReversions,
    calculateEntregaPlantaUpdates,
    calculateEntregaPlantaReversions
} from '../plugins/soplado/sopladoUtils';
import { cleanUndefineds } from '../src/shared/utils/sanitize';
import { getLocalDateString } from '../utils/dateUtils';
import { useAuth } from '../context/AuthContext';
import { getPluginConfig, isPluginEnabledById } from '../src/core/plugins/config';

const APP_LOG_VERSION = '2.9.0';

const isLegacyOrUnifiedPluginEnabled = isPluginEnabledById;

const useDataStoreInternal = () => {
    const { user } = useAuth();
    const [remitos, setRemitos] = useState<Remito[]>([]);
    const [clientes, setClientes] = useState<Cliente[]>([]);
    const [usuarios, setUsuarios] = useState<Usuario[]>([]);
    const [productos, setProductos] = useState<Producto[]>([]);
    const [registrosPago, setRegistrosPago] = useState<RegistroPago[]>([]);
    const [gastos, setGastos] = useState<Gasto[]>([]);
    const [ventasVendedor, setVentasVendedor] = useState<VentaVendedor[]>([]);
    const [facturas, setFacturas] = useState<Factura[]>([]);
    const [contratos, setContratos] = useState<Contrato[]>([]);
    const [servicios, setServicios] = useState<Servicio[]>([]);
    const [planillas, setPlanillas] = useState<PlanillaDiaria[]>([]);
    const [movimientosStockPlanta, setMovimientosStockPlanta] = useState<MovimientoStockPlanta[]>([]);
    const [cierresPlanta, setCierresPlanta] = useState<CierrePlanta[]>([]);
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [causasRecambio, setCausasRecambio] = useState<CausaRecambio[]>([]);
    const [preformas, setPreformas] = useState<Preforma[]>([]);
    const [moldes, setMoldes] = useState<Molde[]>([]);
    const [produccionSoplado, setProduccionSoplado] = useState<ProduccionSoplado[]>([]);
    const [entregasSoplado, setEntregasSoplado] = useState<EntregaSoplado[]>([]);
    const [insumosSoplado, setInsumosSoplado] = useState<InsumoSoplado[]>([]);
    const [proveedores, setProveedores] = useState<Proveedor[]>([]);
    const [facturasProveedor, setFacturasProveedor] = useState<FacturaProveedor[]>([]);
    const [pagosProveedor, setPagosProveedor] = useState<PagoProveedor[]>([]);
    const [empresaSettings, setEmpresaSettings] = useState<EmpresaSettings>({ 
        nombre: 'Distribuidora Aguas Puras',
        nombreFantasia: 'Aguas Puras'
    });
    const [isLoadingData, setIsLoadingData] = useState(false);

    // --- LOGGER ---
    const addLog = useCallback(async (logData: Omit<LogEntry, 'id' | 'timestamp'>) => {
        try {
            await addDoc(collection(db, 'system_logs'), {
                ...logData,
                timestamp: Date.now(),
                version: APP_LOG_VERSION
            });
        } catch (e) {
            console.error("Error crítico al guardar log:", e);
        }
    }, []);

    // 1. Settings listener (all authenticated users)
    useEffect(() => {
        if (!db || !user) return;
        const unsub = onSnapshot(doc(db, 'settings', 'empresa'), (s) => {
            if (s.exists()) {
                setEmpresaSettings(s.data() as EmpresaSettings);
            }
        });
        return () => unsub();
    }, [user]);

    // 2. Core domain listeners (gated by role)
    useEffect(() => {
        if (!db || !user) {
            setRemitos([]);
            setClientes([]);
            setUsuarios([]);
            setProductos([]);
            setRegistrosPago([]);
            setGastos([]);
            setVentasVendedor([]);
            setFacturas([]);
            setContratos([]);
            setServicios([]);
            setPlanillas([]);
            setMovimientosStockPlanta([]);
            setCierresPlanta([]);
            setCausasRecambio([]);
            setLogs([]);
            setIsLoadingData(false);
            return;
        }

        const isAdmin = user.rol === Rol.ADMINISTRADOR;
        const isRepartidor = user.rol === Rol.REPARTIDOR;
        const isSoplador = user.rol === Rol.SOPLADOR;
        const isCliente = user.rol === Rol.CLIENTE;

        let active = true;
        const expectedKeys: string[] = [];
        const settledKeys = new Set<string>();
        const registerKey = (key: string) => {
            expectedKeys.push(key);
            return () => {
                if (!active) return;
                settledKeys.add(key);
                if (settledKeys.size >= expectedKeys.length) {
                    setIsLoadingData(false);
                }
            };
        };
        const handleError = (key: string, done: () => void) => (error: unknown) => {
            console.error(`Error escuchando ${key}:`, error);
            done();
        };

        setIsLoadingData(true);
        const unsub: Array<() => void> = [];

        if (isAdmin || isRepartidor || isSoplador || isCliente) {
            const done = registerKey('productos');
            unsub.push(
                onSnapshot(
                    collection(db, 'productos'),
                    (s) => { setProductos(s.docs.map(d => ({ id: d.id, ...d.data() } as Producto))); done(); },
                    handleError('productos', done)
                )
            );
        }

        if (isAdmin || isRepartidor) {
            const dRem = registerKey('remitos');
            const dCli = registerKey('clientes');
            const dPag = registerKey('registrosPago');
            const dFac = registerKey('facturas');
            unsub.push(
                onSnapshot(collection(db, 'remitos'), (s) => { setRemitos(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, movimientos: data.movimientos || [], recambios: data.recambios || [], pagoIds: data.pagoIds || [] } as Remito; })); dRem(); }, handleError('remitos', dRem)),
                onSnapshot(collection(db, 'clientes'), (s) => { setClientes(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, sucursales: data.sucursales || [], telefonos: data.telefonos || [], emails: data.emails || [], preciosEspeciales: data.preciosEspeciales || [] } as Cliente; })); dCli(); }, handleError('clientes', dCli)),
                onSnapshot(collection(db, 'registrosPago'), (s) => { setRegistrosPago(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, origen: data.origen || { tipo: 'desconocido', id: 'N/A' } } as RegistroPago; })); dPag(); }, handleError('registrosPago', dPag)),
                onSnapshot(collection(db, 'facturas'), (s) => { setFacturas(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, remitosIds: data.remitosIds || [], pagoIds: data.pagoIds || [] } as Factura; })); dFac(); }, handleError('facturas', dFac))
            );
        } else if (isCliente && user.clienteId) {
            const dRem = registerKey('remitos');
            const dCli = registerKey('clientes');
            const dPag = registerKey('registrosPago');
            const dFac = registerKey('facturas');
            unsub.push(
                onSnapshot(query(collection(db, 'remitos'), where('clienteId', '==', user.clienteId)), (s) => { setRemitos(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, movimientos: data.movimientos || [], recambios: data.recambios || [], pagoIds: data.pagoIds || [] } as Remito; })); dRem(); }, handleError('remitos', dRem)),
                onSnapshot(doc(db, 'clientes', user.clienteId), (d) => { setClientes(d.exists() ? [{ id: d.id, ...d.data(), sucursales: d.data().sucursales || [], telefonos: d.data().telefonos || [], emails: d.data().emails || [], preciosEspeciales: d.data().preciosEspeciales || [] } as Cliente] : []); dCli(); }, handleError('clientes', dCli)),
                onSnapshot(query(collection(db, 'registrosPago'), where('clienteId', '==', user.clienteId)), (s) => { setRegistrosPago(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, origen: data.origen || { tipo: 'desconocido', id: 'N/A' } } as RegistroPago; })); dPag(); }, handleError('registrosPago', dPag)),
                onSnapshot(query(collection(db, 'facturas'), where('clienteId', '==', user.clienteId)), (s) => { setFacturas(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, remitosIds: data.remitosIds || [], pagoIds: data.pagoIds || [] } as Factura; })); dFac(); }, handleError('facturas', dFac))
            );
        }

        if (isAdmin || isRepartidor) {
            const dUsu = registerKey('usuarios');
            const dVen = registerKey('ventasVendedor');
            const dPla = registerKey('planillas');
            const dCau = registerKey('causasRecambio');
            unsub.push(
                onSnapshot(collection(db, 'usuarios'), (s) => { setUsuarios(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, comisiones: data.comisiones || [], preciosEspeciales: data.preciosEspeciales || [] } as Usuario; })); dUsu(); }, handleError('usuarios', dUsu)),
                onSnapshot(collection(db, 'ventasVendedor'), (s) => { setVentasVendedor(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, movimientos: data.movimientos || [], pagoIds: data.pagoIds || [] } as VentaVendedor; })); dVen(); }, handleError('ventasVendedor', dVen)),
                onSnapshot(collection(db, 'planillas'), (s) => { setPlanillas(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, cargaInicial: data.cargaInicial || [], recargas: data.recargas || [], devolucion: data.devolucion || [] } as PlanillaDiaria; })); dPla(); }, handleError('planillas', dPla)),
                onSnapshot(collection(db, 'causasRecambio'), (s) => { setCausasRecambio(s.docs.map(d => ({ id: d.id, ...d.data() } as CausaRecambio))); dCau(); }, handleError('causasRecambio', dCau))
            );
        }

        if (isAdmin) {
            const logsQuery = query(collection(db, 'system_logs'), orderBy('timestamp', 'desc'), limit(100));
            const dGas = registerKey('gastos');
            const dCon = registerKey('contratos');
            const dSer = registerKey('servicios');
            const dMov = registerKey('movimientosStockPlanta');
            const dCie = registerKey('cierres_planta');
            const dLog = registerKey('system_logs');
            unsub.push(
                onSnapshot(collection(db, 'gastos'), (s) => { setGastos(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, pagos: data.pagos || [] } as Gasto; })); dGas(); }, handleError('gastos', dGas)),
                onSnapshot(collection(db, 'contratos'), (s) => { setContratos(s.docs.map(d => ({ id: d.id, ...d.data() } as Contrato))); dCon(); }, handleError('contratos', dCon)),
                onSnapshot(collection(db, 'servicios'), (s) => { setServicios(s.docs.map(d => ({ id: d.id, ...d.data() } as Servicio))); dSer(); }, handleError('servicios', dSer)),
                onSnapshot(collection(db, 'movimientosStockPlanta'), (s) => { setMovimientosStockPlanta(s.docs.map(d => ({ id: d.id, ...d.data() } as MovimientoStockPlanta))); dMov(); }, handleError('movimientosStockPlanta', dMov)),
                onSnapshot(collection(db, 'cierres_planta'), (s) => { setCierresPlanta(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, saldos: data.saldos || [] } as CierrePlanta; })); dCie(); }, handleError('cierres_planta', dCie)),
                onSnapshot(logsQuery, (s) => { setLogs(s.docs.map(d => ({ id: d.id, ...d.data() } as LogEntry))); dLog(); }, handleError('system_logs', dLog))
            );
        }

        if (expectedKeys.length === 0) {
            setIsLoadingData(false);
        }

        return () => {
            active = false;
            unsub.forEach(fn => fn());
        };
    }, [user]);

    // 3. Soplado plugin listeners (only when enabled & authorized)
    const sopladoEnabled = isLegacyOrUnifiedPluginEnabled(empresaSettings, 'soplado');
    useEffect(() => {
        if (!db || !user || !sopladoEnabled || (user.rol !== Rol.ADMINISTRADOR && user.rol !== Rol.SOPLADOR)) {
            setPreformas([]);
            setMoldes([]);
            setProduccionSoplado([]);
            setEntregasSoplado([]);
            setInsumosSoplado([]);
            return;
        }
        const unsub = [
            onSnapshot(collection(db, 'preformas'), (s) => setPreformas(s.docs.map(d => ({ id: d.id, ...d.data() } as Preforma)))),
            onSnapshot(collection(db, 'moldes'), (s) => setMoldes(s.docs.map(d => ({ id: d.id, ...d.data() } as Molde)))),
            onSnapshot(collection(db, 'produccion_soplado'), (s) => setProduccionSoplado(s.docs.map(d => ({ id: d.id, ...d.data() } as ProduccionSoplado)))),
            onSnapshot(collection(db, 'entregas_soplado'), (s) => setEntregasSoplado(s.docs.map(d => ({ id: d.id, ...d.data() } as EntregaSoplado)))),
            onSnapshot(collection(db, 'insumos_soplado'), (s) => setInsumosSoplado(s.docs.map(d => ({ id: d.id, ...d.data() } as InsumoSoplado)))),
        ];
        return () => unsub.forEach(fn => fn());
    }, [user, sopladoEnabled]);

    // 4. Proveedores plugin listeners (only when enabled & admin)
    const proveedoresEnabled = isLegacyOrUnifiedPluginEnabled(empresaSettings, 'proveedores');
    useEffect(() => {
        if (!db || !user || !proveedoresEnabled || user.rol !== Rol.ADMINISTRADOR) {
            setProveedores([]);
            setFacturasProveedor([]);
            setPagosProveedor([]);
            return;
        }
        const unsub = [
            onSnapshot(collection(db, 'proveedores'), (s) => setProveedores(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, telefonos: data.telefonos || [], emails: data.emails || [] } as unknown as Proveedor; }))),
            onSnapshot(collection(db, 'facturas_proveedor'), (s) => setFacturasProveedor(s.docs.map(d => { const data = d.data(); return { id: d.id, ...data, items: data.items || [], alicuotasIva: data.alicuotasIva || [], otrosImpuestos: data.otrosImpuestos || [] } as FacturaProveedor; }))),
            onSnapshot(collection(db, 'pagos_proveedor'), (s) => setPagosProveedor(s.docs.map(d => ({ id: d.id, ...d.data() } as PagoProveedor)))),
        ];
        return () => unsub.forEach(fn => fn());
    }, [user, proveedoresEnabled]);

    const addRemito = useCallback(async (r: any) => {
        const { pagos, ...remitoData } = r;
        const batch = writeBatch(db);
        const remitoRef = doc(collection(db, 'remitos'));
        const pagoIds: string[] = [];

        if (pagos && pagos.length > 0) {
            for (const p of pagos) {
                const pagoRef = doc(collection(db, 'registrosPago'));
                batch.set(pagoRef, cleanUndefineds({
                    fecha: remitoData.fecha,
                    monto: p.monto,
                    metodo: p.metodo,
                    origen: { tipo: 'remito', id: remitoRef.id },
                    clienteId: remitoData.clienteId,
                    vendedorId: remitoData.vendedorId
                }));
                pagoIds.push(pagoRef.id);
            }
        }

        batch.set(remitoRef, cleanUndefineds(pagoIds.length > 0 ? { ...remitoData, pagoIds } : remitoData));
        await batch.commit();
    }, []);

    const deleteRemito = useCallback(async (id: string) => {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'remitos', id));

        const q = query(
            collection(db, 'registrosPago'),
            where('origen.tipo', '==', 'remito'),
            where('origen.id', '==', id)
        );
        const snapshot = await getDocs(q);
        snapshot.docs.forEach(d => batch.delete(d.ref));

        await batch.commit();
    }, []);

    const addPagoManual = useCallback(async (p: any) => {
        const { pagos, ...base } = p;
        const groupId = `PM-${Date.now()}`;
        for (const pago of pagos) {
            await addDoc(collection(db, 'registrosPago'), {
                ...base,
                monto: pago.monto,
                metodo: pago.metodo,
                origen: { tipo: 'pago_manual', id: groupId }
            });
        }
    }, []);

    const updateRegistroPago = useCallback(async (p: any) => {
        const { id, pagos, ...data } = p;
        
        // Si no hay array de pagos, es una actualización simple de un solo documento
        if (!pagos) {
            await updateDoc(doc(db, 'registrosPago', id), cleanUndefineds(data));
            return;
        }

        // Si hay array de pagos, estamos editando un grupo (Ingreso Manual, Remito, Venta, etc.)
        const batch = writeBatch(db);
        
        // 1. Buscar todos los pagos con el mismo origen para eliminarlos y recrearlos
        // Esto asegura que si se agregaron o quitaron métodos de pago, el estado sea correcto.
        const q = query(collection(db, 'registrosPago'), where('origen.id', '==', data.origen.id));
        const snapshot = await getDocs(q);
        snapshot.docs.forEach(d => batch.delete(d.ref));
        
        // 2. Crear los nuevos pagos
        const newPagoIds: string[] = [];
        for (const pago of pagos) {
            const newDocRef = doc(collection(db, 'registrosPago'));
            batch.set(newDocRef, cleanUndefineds({
                ...data,
                monto: pago.monto,
                metodo: pago.metodo
            }));
            newPagoIds.push(newDocRef.id);
        }
        
        await batch.commit();

        // 3. Sincronizar pagoIds en el origen si aplica
        if (data.origen.tipo === 'remito') {
            await updateDoc(doc(db, 'remitos', data.origen.id), { pagoIds: newPagoIds });
        } else if (data.origen.tipo === 'venta_vendedor') {
            await updateDoc(doc(db, 'ventasVendedor', data.origen.id), { pagoIds: newPagoIds });
        }
    }, []);

    const deleteRegistroPago = useCallback(async (id: string) => {
        await deleteDoc(doc(db, 'registrosPago', id));
    }, []);

    const updateRemito = useCallback(async (r: any) => {
        const { id, pagos, ...data } = r;
        await updateDoc(doc(db, 'remitos', id), cleanUndefineds(data));

        // Si hay pagos, actualizarlos también para que coincidan en fecha/vendedor/cliente
        if (pagos) {
            await updateRegistroPago({
                fecha: data.fecha,
                vendedorId: data.vendedorId,
                clienteId: data.clienteId || null,
                origen: { tipo: 'remito', id: id },
                pagos
            });
        }
    }, [updateRegistroPago]);

    // Función auxiliar para procesar stock inicial y contratos (reutilizable)
    const processInitialData = async (clienteId: string, stockInicial?: any[], contratosIniciales?: any[], adminId?: string) => {
        // 1. Procesar Stock Inicial (Crear Remitos de Ajuste)
        if (stockInicial && stockInicial.length > 0) {
            const today = getLocalDateString();
            // Agrupar por sucursal para no crear mil remitos
            const stockPorSucursal: Record<string, any[]> = {};
            
            stockInicial.forEach(item => {
                const sucId = item.sucursalId || 'main';
                if (!stockPorSucursal[sucId]) stockPorSucursal[sucId] = [];
                stockPorSucursal[sucId].push(item);
            });

            for (const [sucursalId, items] of Object.entries(stockPorSucursal)) {
                const movimientos = items.map((stock: any) => ({
                    productoId: stock.productoId,
                    entregados: stock.cantidad > 0 ? stock.cantidad : 0,
                    recibidos: stock.cantidad < 0 ? Math.abs(stock.cantidad) : 0
                })).filter((m: any) => m.entregados > 0 || m.recibidos > 0);

                if (movimientos.length > 0) {
                    const remitoAjuste = {
                        fecha: today,
                        clienteId: clienteId,
                        sucursalId: sucursalId === 'main' ? null : sucursalId,
                        vendedorId: adminId || '',
                        puntoVenta: '0000',
                        numero: `INI-${Date.now().toString().slice(-6)}`,
                        esAjuste: true,
                        movimientos
                    };
                    await addDoc(collection(db, 'remitos'), cleanUndefineds(remitoAjuste));
                }
            }
        }

        // 2. Procesar Contratos Iniciales
        if (contratosIniciales && contratosIniciales.length > 0) {
            for (const c of contratosIniciales) {
                await addDoc(collection(db, 'contratos'), cleanUndefineds({ ...c, clienteId: clienteId }));
            }
        }
    };

    const addCliente = useCallback(async (c: any) => {
        const { stockInicial, contratosIniciales, ...data } = c;
        
        // 1. Guardar Cliente
        const docRef = await addDoc(collection(db, 'clientes'), { ...cleanUndefineds(data), estado: EstadoCliente.ACTIVO });
        
        // 2. Procesar Datos Iniciales (AHORA SÍ SE GUARDAN)
        const adminUser = usuarios.find(u => u.rol === Rol.ADMINISTRADOR);
        await processInitialData(docRef.id, stockInicial, contratosIniciales, adminUser?.id || (usuarios.length > 0 ? usuarios[0].id : ''));

        return docRef.id;
    }, [usuarios]);

    const updateCliente = useCallback(async (updatedCliente: Cliente & { 
        stockInicial?: { productoId: string; cantidad: number; sucursalId?: string }[];
        contratosIniciales?: Omit<Contrato, 'id' | 'clienteId'>[];
    }) => {
        const { id, stockInicial, contratosIniciales, ...data } = updatedCliente;
        
        await updateDoc(doc(db, 'clientes', id), cleanUndefineds(data));
        
        // También procesamos en update por si es una auditoría posterior
        const adminUser = usuarios.find(u => u.rol === Rol.ADMINISTRADOR);
        await processInitialData(id, stockInicial, contratosIniciales, adminUser?.id || (usuarios.length > 0 ? usuarios[0].id : ''));

    }, [usuarios]);

    const deleteCliente = useCallback(async (id: string) => {
        await updateDoc(doc(db, 'clientes', id), { estado: EstadoCliente.INACTIVO });
    }, []);

    const reactivarCliente = useCallback(async (id: string) => {
        await updateDoc(doc(db, 'clientes', id), { estado: EstadoCliente.ACTIVO });
    }, []);


    const addGasto = useCallback(async (g: any) => {
        await addDoc(collection(db, 'gastos'), cleanUndefineds(g));
    }, []);

    const addVentaVendedor = useCallback(async (v: any) => {
        const { pagos, ...data } = v;
        const batch = writeBatch(db);
        const ventaRef = doc(collection(db, 'ventasVendedor'));
        const pagoIds: string[] = [];

        if (pagos && pagos.length > 0) {
            for (const p of pagos) {
                const pagoRef = doc(collection(db, 'registrosPago'));
                batch.set(pagoRef, cleanUndefineds({
                    fecha: data.fecha,
                    monto: p.monto,
                    metodo: p.metodo,
                    origen: { tipo: 'venta_vendedor', id: ventaRef.id },
                    vendedorId: data.vendedorId,
                    clienteId: data.clienteId || null
                }));
                pagoIds.push(pagoRef.id);
            }
        }

        batch.set(ventaRef, cleanUndefineds(pagos ? { ...data, pagoIds } : data));
        await batch.commit();
    }, []);


    const updateGasto = useCallback(async (g: any) => {
        const { id, ...data } = g;
        await updateDoc(doc(db, 'gastos', id), cleanUndefineds(data));
    }, []);


    const deleteGasto = useCallback(async (id: string) => {
        await deleteDoc(doc(db, 'gastos', id));
    }, []);

    const updateVentaVendedor = useCallback(async (v: any) => {
        const { id, pagos, ...data } = v;
        await updateDoc(doc(db, 'ventasVendedor', id), cleanUndefineds(data));
        
        // Si hay pagos, actualizarlos también para que coincidan en fecha/vendedor/cliente
        if (pagos) {
            await updateRegistroPago({
                fecha: data.fecha,
                vendedorId: data.vendedorId,
                clienteId: data.clienteId || null,
                origen: { tipo: 'venta_vendedor', id: id },
                pagos
            });
        }
    }, [updateRegistroPago]);

    // NUEVO: Función para eliminar ventas de vendedores (corrección de stock)
    const deleteVentaVendedor = useCallback(async (id: string) => {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'ventasVendedor', id));
        const q = query(collection(db, 'registrosPago'), where('origen.tipo', '==', 'venta_vendedor'), where('origen.id', '==', id));
        const snapshot = await getDocs(q);
        snapshot.docs.forEach(d => batch.delete(d.ref));
        await batch.commit();
    }, []);

    const addUsuario = useCallback(async (u: any) => {
        await addDoc(collection(db, 'usuarios'), cleanUndefineds(u));
    }, []);

    const updateUsuario = useCallback(async (u: any) => {
        const { id, ...data } = u;
        await updateDoc(doc(db, 'usuarios', id), cleanUndefineds(data));
    }, []);

    const addFactura = useCallback(async (f: any) => {
        const batch = writeBatch(db);
        const facturaRef = doc(collection(db, 'facturas'));
        batch.set(facturaRef, {
            ...cleanUndefineds(f),
            estado: EstadoFactura.PENDIENTE
        });
        for (const rid of (f.remitosIds || [])) {
            batch.update(doc(db, 'remitos', rid), { facturaId: facturaRef.id });
        }
        await batch.commit();
    }, []);

    const addPagoToFactura = useCallback(async (facturaId: string, fecha: string, pagos: PagoDetalle[]) => {
        const f = facturas.find(fact => fact.id === facturaId);
        if (!f) return;
        const currentPagos = registrosPago.filter(p => p.origen.tipo === 'factura' && p.origen.id === facturaId);
        const pagoIds = [...(f.pagoIds || [])];
        for (const p of pagos) {
            const pDoc = await addDoc(collection(db, 'registrosPago'), {
                fecha, monto: p.monto, metodo: p.metodo, origen: { tipo: 'factura', id: facturaId }, clienteId: f.clienteId
            });
            pagoIds.push(pDoc.id);
        }
        const totalPagado = [...currentPagos.map(p => p.monto), ...pagos.map(p => p.monto)].reduce((s, p) => s + p, 0);
        const nuevoEstado = totalPagado >= f.monto ? EstadoFactura.PAGADO : EstadoFactura.PAGADO_PARCIAL;
        await updateDoc(doc(db, 'facturas', facturaId), { pagoIds, estado: nuevoEstado });
    }, [facturas, registrosPago]);

    const markFacturaAsSent = useCallback(async (id: string) => {
        await updateDoc(doc(db, 'facturas', id), { enviada: true });
    }, []);

    const addProducto = useCallback(async (p: any) => {
        await addDoc(collection(db, 'productos'), { ...cleanUndefineds(p), estado: EstadoProducto.ACTIVO });
    }, []);

    const updateProducto = useCallback(async (p: any) => {
        const { id, ...data } = p;
        await updateDoc(doc(db, 'productos', id), cleanUndefineds(data));
    }, []);

    const deleteProducto = useCallback(async (id: string) => {
        await updateDoc(doc(db, 'productos', id), { estado: EstadoProducto.INACTIVO });
    }, []);

    const reactivarProducto = useCallback(async (id: string) => {
        await updateDoc(doc(db, 'productos', id), { estado: EstadoProducto.ACTIVO });
    }, []);

    const addServicio = useCallback(async (s: any) => {
        await addDoc(collection(db, 'servicios'), { ...cleanUndefineds(s), estado: EstadoServicio.ACTIVO });
    }, []);

    const updateServicio = useCallback(async (s: any) => {
        const { id, ...data } = s;
        const oldServicio = servicios.find(serv => serv.id === id);
        
        await updateDoc(doc(db, 'servicios', id), cleanUndefineds(data));

        // Propagar cambios en valores (monto y consumo) a los contratos que no tengan valores personalizados
        if (oldServicio) {
            const batch = writeBatch(db);
            const affectedContratos = contratos.filter(c => c.servicioId === id);
            
            let hasChanges = false;
            affectedContratos.forEach(c => {
                const updates: any = {};

                // Propagar montoMensual si el contrato tenía el valor estándar anterior
                if (data.montoMensual !== undefined && data.montoMensual !== oldServicio.montoMensual) {
                    if (c.montoMensual === oldServicio.montoMensual) {
                        updates.montoMensual = data.montoMensual;
                    }
                }

                // Propagar consumoIncluido si el contrato tenía el valor estándar anterior
                if (data.consumoIncluido !== undefined && data.consumoIncluido !== oldServicio.consumoIncluido) {
                    if (c.consumoIncluido === oldServicio.consumoIncluido) {
                        updates.consumoIncluido = data.consumoIncluido;
                    }
                }

                if (Object.keys(updates).length > 0) {
                    batch.update(doc(db, 'contratos', c.id), updates);
                    hasChanges = true;
                }
            });
            
            if (hasChanges) {
                await batch.commit();
            }
        }
    }, [servicios, contratos]);

    const deleteServicio = useCallback(async (id: string) => {
        await updateDoc(doc(db, 'servicios', id), { estado: EstadoServicio.INACTIVO });
    }, []);

    const reactivarServicio = useCallback(async (id: string) => {
        await updateDoc(doc(db, 'servicios', id), { estado: EstadoServicio.ACTIVO });
    }, []);

    const addContrato = useCallback(async (c: any) => {
        await addDoc(collection(db, 'contratos'), cleanUndefineds(c));
    }, []);

    const updateContrato = useCallback(async (c: any) => {
        const { id, ...data } = c;
        await updateDoc(doc(db, 'contratos', id), cleanUndefineds(data));
    }, []);

    const deleteContrato = useCallback(async (id: string) => {
        await deleteDoc(doc(db, 'contratos', id));
    }, []);

    const addMultipleClientes = useCallback(async (cls: Cliente[]) => {
        const batch = writeBatch(db);
        cls.forEach(c => {
            const newDoc = doc(collection(db, 'clientes'));
            batch.set(newDoc, cleanUndefineds(c));
        });
        await batch.commit();
    }, []);

    const deleteAllClientes = useCallback(async () => {
        const snapshot = await getDocs(collection(db, 'clientes'));
        const batch = writeBatch(db);
        snapshot.docs.forEach(d => batch.delete(d.ref));
        await batch.commit();
    }, []);

    const addPlanilla = useCallback(async (p: any) => {
        const batch = writeBatch(db);
        const planillaRef = doc(collection(db, 'planillas'));
        batch.set(planillaRef, cleanUndefineds(p));

        const deltas = new Map<string, number>();
        (p.cargaInicial || []).forEach((item: any) => {
            if (!item.productoId) return;
            deltas.set(item.productoId, (deltas.get(item.productoId) || 0) - (Number(item.cantidad) || 0));
        });
        deltas.forEach((delta, productoId) => {
            if (delta !== 0) {
                batch.update(doc(db, 'productos', productoId), { stockPlanta: increment(delta) });
            }
        });
        await batch.commit();

        addLog({
            level: LogLevel.INFO,
            message: `Planilla abierta para ${usuarios.find(u => u.id === p.repartidorId)?.nombre}`,
            details: `Carga inicial: ${JSON.stringify(p.cargaInicial)}`,
            route: 'planillas'
        });
    }, [usuarios, addLog]);

    const updatePlanilla = useCallback(async (p: any) => {
        const { id, ...data } = p;
        const oldPlanilla = planillas.find(pl => pl.id === id);
        if (!oldPlanilla) return;

        const batch = writeBatch(db);
        batch.update(doc(db, 'planillas', id), cleanUndefineds(data));

        const stockDeltas = new Map<string, { llenos: number; vacios: number }>();
        const addDelta = (productoId: string, llenos: number, vacios: number) => {
            if (!productoId) return;
            const prev = stockDeltas.get(productoId) || { llenos: 0, vacios: 0 };
            stockDeltas.set(productoId, { llenos: prev.llenos + llenos, vacios: prev.vacios + vacios });
        };

        // 1. Lógica de CIERRE
        if (data.estado === EstadoPlanilla.CERRADA && oldPlanilla.estado === EstadoPlanilla.ABIERTA) {
            data.devolucion?.forEach((item: any) => {
                addDelta(item.productoId, Number(item.cantidadLlenos) || 0, Number(item.cantidadVacios) || 0);
            });
            addLog({
                level: LogLevel.INFO,
                message: `Planilla cerrada: ${usuarios.find(u => u.id === oldPlanilla.repartidorId)?.nombre}`,
                details: `Devolución: ${JSON.stringify(data.devolucion)}`,
                route: 'planillas'
            });
        }

        // 1.5 Lógica de REAPERTURA
        if (data.estado === EstadoPlanilla.ABIERTA && oldPlanilla.estado === EstadoPlanilla.CERRADA) {
            oldPlanilla.devolucion?.forEach((item: any) => {
                addDelta(item.productoId, -(Number(item.cantidadLlenos) || 0), -(Number(item.cantidadVacios) || 0));
            });
            addLog({
                level: LogLevel.WARNING,
                message: `Planilla reabierta: ${usuarios.find(u => u.id === oldPlanilla.repartidorId)?.nombre}`,
                details: `Se revirtió la devolución de stock`,
                route: 'planillas'
            });
        }

        // 2. Lógica de RECARGAS: calcular delta neto (revertir viejas + aplicar nuevas)
        // Esto maneja correctamente altas, bajas y ediciones de cualquier recarga intermedia.
        (oldPlanilla.recargas || []).forEach((rec: any) => {
            rec.items?.forEach((item: any) => addDelta(item.productoId, Number(item.cantidad) || 0, 0));
            rec.vaciosDescargados?.forEach((item: any) => addDelta(item.productoId, 0, -(Number(item.cantidad) || 0)));
        });
        (data.recargas || []).forEach((rec: any) => {
            rec.items?.forEach((item: any) => addDelta(item.productoId, -(Number(item.cantidad) || 0), 0));
            rec.vaciosDescargados?.forEach((item: any) => addDelta(item.productoId, 0, Number(item.cantidad) || 0));
        });

        stockDeltas.forEach((delta, productoId) => {
            const updatePayload: Record<string, any> = {};
            if (delta.llenos !== 0) updatePayload.stockPlanta = increment(delta.llenos);
            if (delta.vacios !== 0) updatePayload.stockEnvases = increment(delta.vacios);
            if (Object.keys(updatePayload).length > 0) {
                batch.update(doc(db, 'productos', productoId), updatePayload);
            }
        });

        await batch.commit();
    }, [planillas, usuarios, addLog]);

    const deletePlanilla = useCallback(async (id: string) => {
        const planilla = planillas.find(p => p.id === id);
        if (!planilla) return;

        const batch = writeBatch(db);
        const stockDeltas = new Map<string, { llenos: number; vacios: number }>();
        const addDelta = (productoId: string, llenos: number, vacios: number) => {
            if (!productoId) return;
            const prev = stockDeltas.get(productoId) || { llenos: 0, vacios: 0 };
            stockDeltas.set(productoId, { llenos: prev.llenos + llenos, vacios: prev.vacios + vacios });
        };

        // REVERTIR CARGA INICIAL
        planilla.cargaInicial.forEach(item => {
            addDelta(item.productoId, Number(item.cantidad) || 0, 0);
        });

        // REVERTIR RECARGAS
        planilla.recargas?.forEach(rec => {
            rec.items.forEach(item => addDelta(item.productoId, Number(item.cantidad) || 0, 0));
            rec.vaciosDescargados?.forEach(item => addDelta(item.productoId, 0, -(Number(item.cantidad) || 0)));
        });

        // REVERTIR DEVOLUCION SI ESTABA CERRADA
        if (planilla.estado === EstadoPlanilla.CERRADA) {
            planilla.devolucion?.forEach(item => {
                addDelta(item.productoId, -(Number(item.cantidadLlenos) || 0), -(Number(item.cantidadVacios) || 0));
            });
        }

        stockDeltas.forEach((delta, productoId) => {
            const updatePayload: Record<string, any> = {};
            if (delta.llenos !== 0) updatePayload.stockPlanta = increment(delta.llenos);
            if (delta.vacios !== 0) updatePayload.stockEnvases = increment(delta.vacios);
            if (Object.keys(updatePayload).length > 0) {
                batch.update(doc(db, 'productos', productoId), updatePayload);
            }
        });

        batch.delete(doc(db, 'planillas', id));
        await batch.commit();

        addLog({
            level: LogLevel.WARNING,
            message: `Planilla eliminada: ${usuarios.find(u => u.id === planilla.repartidorId)?.nombre}`,
            details: `Se revirtieron todos los movimientos de stock asociados.`,
            route: 'planillas'
        });
    }, [planillas, usuarios, addLog]);

    const addMovimientoStockPlanta = useCallback(async (mov: Omit<MovimientoStockPlanta, 'id'>) => {
        const batch = writeBatch(db);
        const movRef = doc(collection(db, 'movimientosStockPlanta'));
        batch.set(movRef, cleanUndefineds(mov));

        if (mov.tipo !== 'cierre_fisico' && mov.productoId) {
            const field = mov.esEnvase ? 'stockEnvases' : 'stockPlanta';
            if (mov.tipo === 'entrada') {
                batch.update(doc(db, 'productos', mov.productoId), { [field]: increment(Number(mov.cantidad) || 0) });
            } else if (mov.tipo === 'salida') {
                batch.update(doc(db, 'productos', mov.productoId), { [field]: increment(-(Number(mov.cantidad) || 0)) });
            } else if (mov.tipo === 'ajuste') {
                batch.update(doc(db, 'productos', mov.productoId), { [field]: mov.cantidad });
            }
        }
        await batch.commit();
        return movRef.id;
    }, []);

    const addCierrePlanta = useCallback(async (cierre: Omit<CierrePlanta, 'id'>) => {
        const docRef = await addDoc(collection(db, 'cierres_planta'), cleanUndefineds(cierre));
        
        // Al cerrar, actualizamos el stock de los productos con el valor físico real
        const batch = writeBatch(db);
        for (const saldo of cierre.saldos) {
            const prodRef = doc(db, 'productos', saldo.productoId);
            batch.update(prodRef, { stockPlanta: saldo.cantidadFisica });
            
            // También registramos un movimiento de tipo 'cierre_fisico' para el historial
            const movRef = doc(collection(db, 'movimientosStockPlanta'));
            batch.set(movRef, cleanUndefineds({
                fecha: cierre.fecha,
                productoId: saldo.productoId,
                cantidad: saldo.cantidadFisica,
                tipo: 'cierre_fisico',
                concepto: 'Cierre Diario de Planta',
                esEnvase: false
            }));
        }
        await batch.commit();
        return docRef.id;
    }, []);

    const updateEmpresaSettings = useCallback(async (s: any) => {
        await setDoc(doc(db, 'settings', 'empresa'), cleanUndefineds(s));
    }, []);

    const addCausaRecambio = useCallback(async (causa: Omit<CausaRecambio, 'id'>) => {
        await addDoc(collection(db, 'causasRecambio'), causa);
    }, []);

    const deleteCausaRecambio = useCallback(async (id: string) => {
        await deleteDoc(doc(db, 'causasRecambio', id));
    }, []);

    // --- SOPLADO PLUGIN FUNCTIONS ---

    const addPreforma = useCallback(async (p: Omit<Preforma, 'id'>) => {
        await addDoc(collection(db, 'preformas'), cleanUndefineds(p));
    }, []);

    const updatePreforma = useCallback(async (p: Preforma) => {
        const { id, ...data } = p;
        await updateDoc(doc(db, 'preformas', id), cleanUndefineds(data));
    }, []);

    const deletePreforma = useCallback(async (id: string) => {
        await deleteDoc(doc(db, 'preformas', id));
    }, []);

    const addMolde = useCallback(async (m: Omit<Molde, 'id'>) => {
        await addDoc(collection(db, 'moldes'), cleanUndefineds(m));
    }, []);

    const updateMolde = useCallback(async (m: Molde) => {
        const { id, ...data } = m;
        await updateDoc(doc(db, 'moldes', id), cleanUndefineds(data));
    }, []);

    const deleteMolde = useCallback(async (id: string) => {
        await deleteDoc(doc(db, 'moldes', id));
    }, []);

    const addInsumoSoplado = useCallback(async (insumo: Omit<InsumoSoplado, 'id'>) => {
        await addDoc(collection(db, 'insumos_soplado'), cleanUndefineds(insumo));
    }, []);

    const updateInsumoSoplado = useCallback(async (insumo: InsumoSoplado) => {
        const { id, ...data } = insumo;
        await updateDoc(doc(db, 'insumos_soplado', id), cleanUndefineds(data));
    }, []);

    const deleteInsumoSoplado = useCallback(async (id: string) => {
        await deleteDoc(doc(db, 'insumos_soplado', id));
    }, []);

    const addProduccionSoplado = useCallback(async (prod: Omit<ProduccionSoplado, 'id'>) => {
        const batch = writeBatch(db);
        
        // 1. Registrar producción
        const prodRef = doc(collection(db, 'produccion_soplado'));
        batch.set(prodRef, cleanUndefineds(prod));

        // 2. Descontar preforma y sumar stock al molde
        const prodUpdates = calculateProduccionSubmits(prod, moldes);
        if (prodUpdates) {
            batch.update(doc(db, 'moldes', prodUpdates.moldeId), { stockActual: prodUpdates.newStock });
            
            const preforma = preformas.find(p => p.id === prodUpdates.preformaId);
            if (preforma) {
                const totalConsumido = Number(prod.cantidadProducida) + Number(prod.merma);
                const newStockPreforma = Number(preforma.stockActual) - totalConsumido;
                batch.update(doc(db, 'preformas', preforma.id), { stockActual: newStockPreforma });
            }
        }

        await batch.commit();
    }, [moldes, preformas]);

    const deleteProduccionSoplado = useCallback(async (id: string) => {
        const prod = produccionSoplado.find(p => p.id === id);
        if (!prod) return;

        const batch = writeBatch(db);
        
        // 1. Revertir stock de preforma y molde
        const revertUpdates = calculateProduccionReversions(prod, moldes);
        if (revertUpdates) {
            batch.update(doc(db, 'moldes', revertUpdates.moldeId), { stockActual: revertUpdates.newStock });
            
            const preforma = preformas.find(p => p.id === revertUpdates.preformaId);
            if (preforma) {
                const totalConsumido = Number(prod.cantidadProducida) + Number(prod.merma);
                const newStockPreforma = Number(preforma.stockActual) + totalConsumido;
                batch.update(doc(db, 'preformas', preforma.id), { stockActual: newStockPreforma });
            }
        }

        // 2. Eliminar producción
        batch.delete(doc(db, 'produccion_soplado', id));

        await batch.commit();
    }, [produccionSoplado, moldes, preformas]);

    const updateProduccionSoplado = useCallback(async (prod: ProduccionSoplado) => {
        const oldProd = produccionSoplado.find(p => p.id === prod.id);
        if (!oldProd) return;

        const batch = writeBatch(db);

        // Revertir vieja producción en memoria y aplicar la nueva
        const oldRevertUpdates = calculateProduccionReversions(oldProd, moldes);
        const virtualMoldes = moldes.map(m => m.id === oldRevertUpdates?.moldeId ? { ...m, stockActual: oldRevertUpdates.newStock } : m);
        const newUpdates = calculateProduccionSubmits(prod, virtualMoldes);

        if (newUpdates) {
            batch.update(doc(db, 'moldes', newUpdates.moldeId), { stockActual: newUpdates.newStock });
            
            const preforma = preformas.find(p => p.id === newUpdates.preformaId);
            if (preforma) {
                const oldConsumido = Number(oldProd.cantidadProducida) + Number(oldProd.merma);
                const newConsumido = Number(prod.cantidadProducida) + Number(prod.merma);
                const diff = newConsumido - oldConsumido;
                const newStockPreforma = Number(preforma.stockActual) - diff;
                batch.update(doc(db, 'preformas', preforma.id), { stockActual: newStockPreforma });
            }
        }

        const { id: _id, ...prodData } = prod;
        batch.update(doc(db, 'produccion_soplado', prod.id), cleanUndefineds(prodData) as Record<string, any>);
        await batch.commit();
    }, [produccionSoplado, moldes, preformas]);

    const isSopladoPlantIntegrated = useCallback(() => {
        const cfg = getPluginConfig<{ integratedWithPlant?: boolean; integrationEnabled?: boolean }>(
            empresaSettings,
            'soplado'
        );
        return (cfg.integratedWithPlant ?? cfg.integrationEnabled) === true;
    }, [empresaSettings]);

    const addEntregaSoplado = useCallback(async (entrega: Omit<EntregaSoplado, 'id'>) => {
        const batch = writeBatch(db);
        
        // 1. Registrar entrega
        const entregaRef = doc(collection(db, 'entregas_soplado'));
        batch.set(entregaRef, cleanUndefineds(entrega));

        // 2. Integración con Planta (si está habilitada) y Descuento de stock en Soplado
        // Soplado: descontamos el stock del molde porque los bidones salen del sector
        const moldeUpdates = calculateEntregaMoldeUpdates(entrega, moldes);
        if (moldeUpdates) {
            batch.update(doc(db, 'moldes', moldeUpdates.moldeId), { stockActual: moldeUpdates.newStock });
        }

        if (entrega.destino === 'PLANTA' && isSopladoPlantIntegrated()) {
            const plantaUpdates = calculateEntregaPlantaUpdates(entrega, productos);
            if (plantaUpdates) {
                batch.update(doc(db, 'productos', plantaUpdates.productoId), { stockEnvases: plantaUpdates.newStockEnvases });
            }
        }

        // 3. Descontar stock de insumos asociados
        const updates = calculateInsumoStockUpdates(entrega, insumosSoplado);
        updates.forEach(update => {
            batch.update(doc(db, 'insumos_soplado', update.id), { stockActual: update.newStock });
        });

        await batch.commit();
    }, [moldes, productos, insumosSoplado, isSopladoPlantIntegrated]);

    const deleteEntregaSoplado = useCallback(async (id: string) => {
        const entrega = entregasSoplado.find(e => e.id === id);
        if (!entrega) return;

        const batch = writeBatch(db);
        
        // 1. Revertir integración con Planta y Stock de Soplado
        // Soplado: devolvemos los bidones al sector
        const revertMoldeUpdates = calculateEntregaMoldeReversions(entrega, moldes);
        if (revertMoldeUpdates) {
            batch.update(doc(db, 'moldes', revertMoldeUpdates.moldeId), { stockActual: revertMoldeUpdates.newStock });
        }

        if (entrega.destino === 'PLANTA' && isSopladoPlantIntegrated()) {
            const revertPlantaUpdates = calculateEntregaPlantaReversions(entrega, productos);
            if (revertPlantaUpdates) {
                batch.update(doc(db, 'productos', revertPlantaUpdates.productoId), { stockEnvases: revertPlantaUpdates.newStockEnvases });
            }
        }

        // 2. Revertir stock de insumos asociados
        const updates = calculateInsumoStockReversions(entrega, insumosSoplado);
        updates.forEach(update => {
            batch.update(doc(db, 'insumos_soplado', update.id), { stockActual: update.newStock });
        });

        // 3. Eliminar entrega
        batch.delete(doc(db, 'entregas_soplado', id));

        await batch.commit();
    }, [entregasSoplado, moldes, productos, insumosSoplado, isSopladoPlantIntegrated]);

    const updateEntregaSoplado = useCallback(async (entrega: EntregaSoplado) => {
        const oldEntrega = entregasSoplado.find(e => e.id === entrega.id);
        if (!oldEntrega) return;

        const batch = writeBatch(db);
        const plantIntegrated = isSopladoPlantIntegrated();

        // Old Reversals
        const insumoReversas = calculateInsumoStockReversions(oldEntrega, insumosSoplado);
        const moldeReversas = calculateEntregaMoldeReversions(oldEntrega, moldes);
        const plantaReversas = oldEntrega.destino === 'PLANTA' && plantIntegrated ? calculateEntregaPlantaReversions(oldEntrega, productos) : null;

        let insumoStocks = new Map(insumosSoplado.map(i => [i.id, Number(i.stockActual) || 0]));
        let moldeStocks = new Map(moldes.map(m => [m.id, Number(m.stockActual) || 0]));
        let prodEnvasesStocks = new Map(productos.map(p => [p.id, Number(p.stockEnvases) || 0]));

        insumoReversas.forEach(r => insumoStocks.set(r.id, r.newStock));
        if (moldeReversas) moldeStocks.set(moldeReversas.moldeId, moldeReversas.newStock);
        if (plantaReversas) prodEnvasesStocks.set(plantaReversas.productoId, plantaReversas.newStockEnvases);
        
        const virtualInsumos = insumosSoplado.map(i => ({...i, stockActual: insumoStocks.get(i.id) || 0}));
        const virtualMoldes = moldes.map(m => ({...m, stockActual: moldeStocks.get(m.id) || 0}));
        const virtualProductos = productos.map(p => ({...p, stockEnvases: prodEnvasesStocks.get(p.id) || 0}));

        const newInsumoUpdates = calculateInsumoStockUpdates(entrega, virtualInsumos);
        newInsumoUpdates.forEach(r => insumoStocks.set(r.id, r.newStock));
        
        const newMoldeUpdates = calculateEntregaMoldeUpdates(entrega, virtualMoldes);
        if (newMoldeUpdates) moldeStocks.set(newMoldeUpdates.moldeId, newMoldeUpdates.newStock);
        
        const newPlantaUpdates = entrega.destino === 'PLANTA' && plantIntegrated ? calculateEntregaPlantaUpdates(entrega, virtualProductos) : null;
        if (newPlantaUpdates) prodEnvasesStocks.set(newPlantaUpdates.productoId, newPlantaUpdates.newStockEnvases);

        // Apply changes
        insumosSoplado.forEach(i => {
           if (insumoStocks.get(i.id) !== Number(i.stockActual)) batch.update(doc(db, 'insumos_soplado', i.id), { stockActual: insumoStocks.get(i.id) });
        });
        moldes.forEach(m => {
           if (moldeStocks.get(m.id) !== Number(m.stockActual)) batch.update(doc(db, 'moldes', m.id), { stockActual: moldeStocks.get(m.id) });
        });
        productos.forEach(p => {
           if (prodEnvasesStocks.get(p.id) !== Number(p.stockEnvases)) batch.update(doc(db, 'productos', p.id), { stockEnvases: prodEnvasesStocks.get(p.id) });
        });

        const { id: _id, ...entregaData } = entrega;
        batch.update(doc(db, 'entregas_soplado', entrega.id), cleanUndefineds(entregaData) as Record<string, any>);
        await batch.commit();
    }, [entregasSoplado, insumosSoplado, moldes, productos]);

    const updateRutasMasivo = useCallback(async (updates: { clienteId: string, sucursalId: string, dia: DiaSemana, repartidorId: string | null }[]) => {
        if (!updates.length) return;

        const clienteUpdates = new Map<string, { cliente: Cliente, sucursalesMap: Map<string, Sucursal> }>();

        for (const update of updates) {
            if (!clienteUpdates.has(update.clienteId)) {
                const cliente = clientes.find(c => c.id === update.clienteId);
                if (cliente) {
                    const sMap = new Map<string, Sucursal>(cliente.sucursales.map(s => [s.id, { ...s }]));
                    clienteUpdates.set(update.clienteId, { cliente, sucursalesMap: sMap });
                }
            }
        }

        const batch = writeBatch(db);

        updates.forEach(({ clienteId, sucursalId, dia, repartidorId }) => {
            const data = clienteUpdates.get(clienteId);
            if (!data) return;

            const sucursal = data.sucursalesMap.get(sucursalId);
            if (!sucursal) return;

            const currentDays = new Set(sucursal.diasReparto || []);
            if (repartidorId) {
                currentDays.add(dia);
            } else {
                currentDays.delete(dia);
            }
            sucursal.diasReparto = Array.from(currentDays);

            const repartidoresMap = { ...(sucursal.repartidoresPorDia || {}) };
            if (repartidorId) {
                repartidoresMap[dia] = repartidorId;
            } else {
                delete repartidoresMap[dia];
            }
            sucursal.repartidoresPorDia = repartidoresMap;
        });

        clienteUpdates.forEach(({ cliente, sucursalesMap }) => {
            const nuevasSucursales = Array.from(sucursalesMap.values());
            const ref = doc(db, 'clientes', cliente.id);
            batch.update(ref, { sucursales: nuevasSucursales });
        });

        await batch.commit();
    }, [clientes]);

    const actions = useMemo(() => ({
        addRemito, updateRemito, deleteRemito, addCliente, updateCliente, deleteCliente, reactivarCliente,
        addPagoManual, addGasto, addVentaVendedor, updateRegistroPago, updateGasto, deleteRegistroPago, deleteGasto, updateVentaVendedor, deleteVentaVendedor,
        addUsuario, updateUsuario, addFactura, addPagoToFactura, markFacturaAsSent,
        addProducto, updateProducto, deleteProducto, reactivarProducto,
        addServicio, updateServicio, deleteServicio, reactivarServicio,
        addContrato, updateContrato, deleteContrato, addMultipleClientes, deleteAllClientes,
        addPlanilla, updatePlanilla, deletePlanilla, addMovimientoStockPlanta, addCierrePlanta, updateEmpresaSettings, updateRutasMasivo,
        addCausaRecambio, deleteCausaRecambio,
        addPreforma, updatePreforma, deletePreforma,
        addMolde, updateMolde, deleteMolde,
        addInsumoSoplado, updateInsumoSoplado, deleteInsumoSoplado,
        addProduccionSoplado, updateProduccionSoplado, deleteProduccionSoplado,
        addEntregaSoplado, updateEntregaSoplado, deleteEntregaSoplado,
        addLog
    }), [
        addRemito, updateRemito, deleteRemito, addCliente, updateCliente, deleteCliente, reactivarCliente,
        addPagoManual, addGasto, addVentaVendedor, updateRegistroPago, updateGasto, deleteRegistroPago, deleteGasto, updateVentaVendedor, deleteVentaVendedor,
        addUsuario, updateUsuario, addFactura, addPagoToFactura, markFacturaAsSent,
        addProducto, updateProducto, deleteProducto, reactivarProducto,
        addServicio, updateServicio, deleteServicio, reactivarServicio,
        addContrato, updateContrato, deleteContrato, addMultipleClientes, deleteAllClientes,
        addPlanilla, updatePlanilla, deletePlanilla, addMovimientoStockPlanta, addCierrePlanta, updateEmpresaSettings, updateRutasMasivo,
        addCausaRecambio, deleteCausaRecambio,
        addPreforma, updatePreforma, deletePreforma,
        addMolde, updateMolde, deleteMolde,
        addInsumoSoplado, updateInsumoSoplado, deleteInsumoSoplado,
        addProduccionSoplado, updateProduccionSoplado, deleteProduccionSoplado,
        addEntregaSoplado, updateEntregaSoplado, deleteEntregaSoplado,
        addLog
    ]);

    const value = useMemo(() => ({
        remitos, clientes, usuarios, productos, registrosPago, gastos, ventasVendedor, facturas, contratos, servicios, planillas, movimientosStockPlanta, empresaSettings, logs, causasRecambio,
        preformas, moldes, produccionSoplado, entregasSoplado, insumosSoplado,
        proveedores, facturasProveedor, pagosProveedor,
        cierresPlanta,
        isLoadingData,
        ...actions,
    }), [
        remitos, clientes, usuarios, productos, registrosPago, gastos, ventasVendedor, facturas, contratos, servicios, planillas, movimientosStockPlanta, empresaSettings, logs, causasRecambio,
        preformas, moldes, produccionSoplado, entregasSoplado, insumosSoplado,
        proveedores, facturasProveedor, pagosProveedor,
        cierresPlanta,
        isLoadingData,
        actions,
    ]);

    return { value, actions };
};

type DataStoreBundle = ReturnType<typeof useDataStoreInternal>;
type DataStoreValue = DataStoreBundle['value'];
type DataStoreActions = DataStoreBundle['actions'];

const DataStoreContext = createContext<DataStoreValue | undefined>(undefined);
const DataStoreActionsContext = createContext<DataStoreActions | undefined>(undefined);

export const DataStoreProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { value, actions } = useDataStoreInternal();
    return React.createElement(
        DataStoreActionsContext.Provider,
        { value: actions },
        React.createElement(DataStoreContext.Provider, { value }, children)
    );
};

export const useDataStore = (): DataStoreValue => {
    const context = useContext(DataStoreContext);
    if (!context) {
        throw new Error('useDataStore must be used within a DataStoreProvider');
    }
    return context;
};

export const useDataStoreActions = (): DataStoreActions => {
    const context = useContext(DataStoreActionsContext);
    if (!context) {
        throw new Error('useDataStoreActions must be used within a DataStoreProvider');
    }
    return context;
};

