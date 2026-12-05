import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from './lib/supabase';

interface Producto {
  id: string;
  sku: string | null;
  nombre: string;
  categoria: string;
  costo_compra_usd: number;
  precio_venta_usd: number;
  stock_actual: number;
  stock_minimo: number;
}

interface Venta {
  id: string;
  cliente_nombre: string | null;
  cliente_rif_telefono: string | null;
  metodo_pago: string;
  estado_pago: string;
  tasa_aplicada: number;
  total_usd: number;
  total_bs: number;
  costo_total_usd: number;
  ganancia_neta_usd: number;
  creado_en: string;
}

interface Gasto {
  id: string;
  concepto: string;
  categoria: string;
  monto_usd: number;
  metodo_pago: string;
  fecha: string;
}

interface MovimientoInventario {
  id: string;
  producto_id: string;
  tipo: 'entrada' | 'merma' | 'conteo_fisico';
  cantidad: number;
  stock_anterior: number;
  stock_nuevo: number;
  motivo: string;
  responsable: string;
  creado_en: string;
  productos?: { nombre: string; sku: string | null } | null;
}

interface ItemCarrito {
  producto: Producto;
  cantidad: number;
}

type VistaActiva = 'pos' | 'inventario' | 'caja' | 'config';

export default function App() {
  const [vista, setVista] = useState<VistaActiva>('pos');

  const [productos, setProductos] = useState<Producto[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoInventario[]>([]);

  const [nombreNegocio, setNombreNegocio] = useState('Sistema Comercial B2B');
  const [tasaBs, setTasaBs] = useState<number>(52.5);
  const [pinAdminGuardado, setPinAdminGuardado] = useState('1234');
  const [nuevoPinAdmin, setNuevoPinAdmin] = useState('1234');
  const [configId, setConfigId] = useState<string | null>(null);

  // Control de rol (Anti-robo)
  const [esDueno, setEsDueno] = useState(false);
  const [pinIngresado, setPinIngresado] = useState('');
  const [operadorActual, setOperadorActual] = useState('Cajero Turno 1');

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [procesandoVenta, setProcesandoVenta] = useState(false);
  const [guardandoGasto, setGuardandoGasto] = useState(false);
  const [guardandoMovimiento, setGuardandoMovimiento] = useState(false);
  const [mensaje, setMensaje] = useState<{ texto: string; tipo: 'info' | 'error' | 'ok' } | null>(null);

  // Filtros de caja
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [metodoFiltro, setMetodoFiltro] = useState('Todos');
  const [busquedaProducto, setBusquedaProducto] = useState('');

  // Formulario nuevo producto (solo Dueño)
  const [sku, setSku] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('Víveres');
  const [costoCompra, setCostoCompra] = useState('');
  const [precioVenta, setPrecioVenta] = useState('');
  const [stockActual, setStockActual] = useState('');
  const [stockMinimo, setStockMinimo] = useState('5');

  // Edición de precios (solo Dueño)
  const [editandoPrecioId, setEditandoPrecioId] = useState<string | null>(null);
  const [editCosto, setEditCosto] = useState('');
  const [editPrecio, setEditPrecio] = useState('');

  // Formulario Movimiento / Auditoría de Inventario
  const [movProductoId, setMovProductoId] = useState('');
  const [movTipo, setMovTipo] = useState<'entrada' | 'merma' | 'conteo_fisico'>('entrada');
  const [movCantidad, setMovCantidad] = useState('');
  const [movMotivo, setMovMotivo] = useState('');

  // Punto de venta B2B
  const [productoSeleccionadoId, setProductoSeleccionadoId] = useState('');
  const [cantidadVenta, setCantidadVenta] = useState('1');
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const [clienteNombre, setClienteNombre] = useState('');
  const [clienteRifTelefono, setClienteRifTelefono] = useState('');
  const [metodoPago, setMetodoPago] = useState('Pago Móvil');
  const [estadoPago, setEstadoPago] = useState<'Pagado' | 'Pendiente'>('Pagado');

  // Formulario gasto
  const [conceptoGasto, setConceptoGasto] = useState('');
  const [categoriaGasto, setCategoriaGasto] = useState('Servicios');
  const [montoGastoUsd, setMontoGastoUsd] = useState('');
  const [metodoPagoGasto, setMetodoPagoGasto] = useState('Efectivo USD');
  const [fechaGasto, setFechaGasto] = useState(() => new Date().toLocaleDateString('en-CA'));

  async function cargarDatos() {
    setCargando(true);

    const [
      { data: prodData, error: prodError },
      { data: cfgData, error: cfgError },
      { data: ventasData, error: ventasError },
      { data: gastosData, error: gastosError },
      { data: movData, error: movError },
    ] = await Promise.all([
      supabase
        .from('productos')
        .select('id, sku, nombre, categoria, costo_compra_usd, precio_venta_usd, stock_actual, stock_minimo')
        .order('creado_en', { ascending: false }),
      supabase
        .from('configuracion_negocio')
        .select('id, nombre_negocio, tasa_cambio_bs, pin_admin')
        .limit(1)
        .maybeSingle(),
      supabase
        .from('ventas')
        .select('id, cliente_nombre, cliente_rif_telefono, metodo_pago, estado_pago, tasa_aplicada, total_usd, total_bs, costo_total_usd, ganancia_neta_usd, creado_en')
        .order('creado_en', { ascending: false })
        .limit(100),
      supabase
        .from('gastos')
        .select('id, concepto, categoria, monto_usd, metodo_pago, fecha')
        .order('fecha', { ascending: false })
        .limit(100),
      supabase
        .from('movimientos_inventario')
        .select('id, producto_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo, responsable, creado_en, productos(nombre, sku)')
        .order('creado_en', { ascending: false })
        .limit(50),
    ]);

    if (prodError) {
      setMensaje({ texto: `Error al cargar inventario: ${prodError.message}`, tipo: 'error' });
    } else {
      const lista = prodData || [];
      setProductos(lista);
      if (lista.length > 0) {
        if (!productoSeleccionadoId) {
          const primeroConStock = lista.find((p) => p.stock_actual > 0) || lista[0];
          setProductoSeleccionadoId(primeroConStock.id);
        }
        if (!movProductoId) {
          setMovProductoId(lista[0].id);
        }
      }
    }

    if (!cfgError && cfgData) {
      setConfigId(cfgData.id);
      if (cfgData.nombre_negocio) setNombreNegocio(cfgData.nombre_negocio);
      setTasaBs(Number(cfgData.tasa_cambio_bs) || 52.5);
      const pinDb = cfgData.pin_admin || '1234';
      setPinAdminGuardado(pinDb);
      setNuevoPinAdmin(pinDb);
    }

    if (!ventasError) setVentas(ventasData || []);
    if (!gastosError) setGastos(gastosData || []);
    if (!movError && movData) {
      setMovimientos(movData as unknown as MovimientoInventario[]);
    }

    setCargando(false);
  }

  useEffect(() => {
    cargarDatos();
  }, []);

  function handleDesbloquearDueno(e: FormEvent) {
    e.preventDefault();
    if (pinIngresado === pinAdminGuardado) {
      setEsDueno(true);
      setPinIngresado('');
      setMensaje({ texto: 'Modo Dueño activado. Control total de inventario y márgenes habilitado.', tipo: 'ok' });
    } else {
      setMensaje({ texto: 'PIN incorrecto. Acceso denegado.', tipo: 'error' });
    }
  }

  async function handleGuardarConfiguracion(e: FormEvent) {
    e.preventDefault();
    if (!esDueno || !configId || tasaBs <= 0) return;
    const pinFinal = nuevoPinAdmin.trim() || '1234';

    const { error } = await supabase
      .from('configuracion_negocio')
      .update({
        nombre_negocio: nombreNegocio.trim() || 'Sistema Comercial B2B',
        tasa_cambio_bs: tasaBs,
        pin_admin: pinFinal,
        actualizado_en: new Date().toISOString(),
      })
      .eq('id', configId);

    if (error) {
      setMensaje({ texto: `Error al guardar configuración: ${error.message}`, tipo: 'error' });
    } else {
      setPinAdminGuardado(pinFinal);
      setMensaje({ texto: `Configuración guardada (${nombreNegocio.trim()} · Bs. ${tasaBs.toFixed(2)}).`, tipo: 'ok' });
    }
  }

  async function handleCrearProducto(e: FormEvent) {
    e.preventDefault();
    if (!esDueno) return;
    setMensaje(null);

    if (!nombre.trim()) {
      setMensaje({ texto: 'Escribe el nombre del producto.', tipo: 'error' });
      return;
    }

    setGuardando(true);
    const stockInit = Math.max(0, Math.floor(Number(stockActual) || 0));

    const { data: prodCreado, error } = await supabase
      .from('productos')
      .insert({
        sku: sku.trim() || null,
        nombre: nombre.trim(),
        categoria: categoria.trim() || 'General',
        costo_compra_usd: Number(costoCompra) || 0,
        precio_venta_usd: Number(precioVenta) || 0,
        stock_actual: stockInit,
        stock_minimo: Number(stockMinimo) || 5,
      })
      .select('id')
      .single();

    if (!error && prodCreado && stockInit > 0) {
      await supabase.from('movimientos_inventario').insert({
        producto_id: prodCreado.id,
        tipo: 'entrada',
        cantidad: stockInit,
        stock_anterior: 0,
        stock_nuevo: stockInit,
        motivo: 'Inventario inicial al crear producto',
        responsable: `Dueño (${operadorActual})`,
      });
    }

    setGuardando(false);

    if (error) {
      setMensaje({ texto: `No se pudo guardar: ${error.message}`, tipo: 'error' });
      return;
    }

    setSku('');
    setNombre('');
    setCostoCompra('');
    setPrecioVenta('');
    setStockActual('');
    setStockMinimo('5');
    setMensaje({ texto: 'Producto creado y registrado en bitácora.', tipo: 'ok' });
    await cargarDatos();
  }

  function iniciarEdicionPrecio(p: Producto) {
    if (!esDueno) return;
    setEditandoPrecioId(p.id);
    setEditCosto(String(p.costo_compra_usd));
    setEditPrecio(String(p.precio_venta_usd));
  }

  async function guardarEdicionPrecio(id: string) {
    if (!esDueno) return;
    const { error } = await supabase
      .from('productos')
      .update({
        costo_compra_usd: Number(editCosto) || 0,
        precio_venta_usd: Number(editPrecio) || 0,
      })
      .eq('id', id);

    if (error) {
      setMensaje({ texto: `Error al actualizar precios: ${error.message}`, tipo: 'error' });
      return;
    }

    setEditandoPrecioId(null);
    setMensaje({ texto: 'Precios actualizados correctamente.', tipo: 'ok' });
    await cargarDatos();
  }

  async function handleRegistrarMovimiento(e: FormEvent) {
    e.preventDefault();
    if (!esDueno) return;
    setMensaje(null);

    const prod = productos.find((p) => p.id === movProductoId);
    const cant = Math.floor(Number(movCantidad));

    if (!prod) {
      setMensaje({ texto: 'Selecciona un producto.', tipo: 'error' });
      return;
    }
    if (!movMotivo.trim()) {
      setMensaje({ texto: 'El motivo es obligatorio para auditar el inventario.', tipo: 'error' });
      return;
    }
    if (Number.isNaN(cant) || cant < 0 || (movTipo !== 'conteo_fisico' && cant <= 0)) {
      setMensaje({ texto: 'Ingresa una cantidad válida.', tipo: 'error' });
      return;
    }

    const stockAnterior = prod.stock_actual;
    let stockNuevo = stockAnterior;
    let cantidadRegistrada = cant;

    if (movTipo === 'entrada') {
      stockNuevo = stockAnterior + cant;
    } else if (movTipo === 'merma') {
      if (cant > stockAnterior) {
        setMensaje({ texto: `No puedes descontar ${cant} si solo hay ${stockAnterior} en sistema.`, tipo: 'error' });
        return;
      }
      stockNuevo = stockAnterior - cant;
      cantidadRegistrada = -cant;
    } else if (movTipo === 'conteo_fisico') {
      stockNuevo = cant;
      cantidadRegistrada = cant - stockAnterior;
    }

    setGuardandoMovimiento(true);
    const { error } = await supabase.from('movimientos_inventario').insert({
      producto_id: prod.id,
      tipo: movTipo,
      cantidad: cantidadRegistrada,
      stock_anterior: stockAnterior,
      stock_nuevo: stockNuevo,
      motivo: movMotivo.trim(),
      responsable: `Dueño (${operadorActual})`,
    });
    setGuardandoMovimiento(false);

    if (error) {
      setMensaje({ texto: `Error al registrar movimiento: ${error.message}`, tipo: 'error' });
      return;
    }

    setMovCantidad('');
    setMovMotivo('');
    setMensaje({
      texto:
        movTipo === 'conteo_fisico' && cantidadRegistrada < 0
          ? `Conteo guardado. ALERTA: Faltante de ${Math.abs(cantidadRegistrada)} unidad(es) en ${prod.nombre}.`
          : `Movimiento (${movTipo}) guardado en bitácora.`,
      tipo: movTipo === 'conteo_fisico' && cantidadRegistrada < 0 ? 'error' : 'ok',
    });
    await cargarDatos();
  }

  function handleAgregarAlCarrito(e: FormEvent) {
    e.preventDefault();
    setMensaje(null);

    const producto = productos.find((p) => p.id === productoSeleccionadoId);
    const cant = Math.floor(Number(cantidadVenta));

    if (!producto) {
      setMensaje({ texto: 'Selecciona un producto.', tipo: 'error' });
      return;
    }
    if (!cant || cant <= 0) {
      setMensaje({ texto: 'La cantidad debe ser mayor a 0.', tipo: 'error' });
      return;
    }

    const existente = carrito.find((item) => item.producto.id === producto.id);
    const cantidadTotalDeseada = (existente?.cantidad || 0) + cant;

    if (cantidadTotalDeseada > producto.stock_actual) {
      setMensaje({ texto: `Stock insuficiente para ${producto.nombre} (Disponible: ${producto.stock_actual}).`, tipo: 'error' });
      return;
    }

    if (existente) {
      setCarrito(
        carrito.map((item) =>
          item.producto.id === producto.id ? { ...item, cantidad: cantidadTotalDeseada } : item
        )
      );
    } else {
      setCarrito([...carrito, { producto, cantidad: cant }]);
    }

    setCantidadVenta('1');
  }

  function handleQuitarItem(productoId: string) {
    setCarrito(carrito.filter((item) => item.producto.id !== productoId));
  }

  const totalesCarrito = useMemo(() => {
    const totalUsd = carrito.reduce(
      (acc, item) => acc + item.cantidad * Number(item.producto.precio_venta_usd),
      0
    );
    const costoUsd = carrito.reduce(
      (acc, item) => acc + item.cantidad * Number(item.producto.costo_compra_usd),
      0
    );
    const totalBs = totalUsd * tasaBs;
    const gananciaUsd = totalUsd - costoUsd;
    return { totalUsd, costoUsd, totalBs, gananciaUsd };
  }, [carrito, tasaBs]);

  async function handleRegistrarVenta() {
    if (carrito.length === 0) {
      setMensaje({ texto: 'Agrega al menos un producto al pedido.', tipo: 'error' });
      return;
    }

    setProcesandoVenta(true);
    setMensaje(null);

    const clienteEtiqueta = clienteNombre.trim() || 'Cliente Mostrador';
    const operadorEtiqueta = operadorActual.trim() || 'Sin identificar';

    const { data: ventaCreada, error: ventaError } = await supabase
      .from('ventas')
      .insert({
        cliente_nombre: `${clienteEtiqueta} [${operadorEtiqueta}]`,
        cliente_rif_telefono: clienteRifTelefono.trim() || null,
        metodo_pago: estadoPago === 'Pendiente' ? 'Crédito' : metodoPago,
        estado_pago: estadoPago,
        tasa_aplicada: tasaBs,
        total_usd: Number(totalesCarrito.totalUsd.toFixed(2)),
        total_bs: Number(totalesCarrito.totalBs.toFixed(2)),
        costo_total_usd: Number(totalesCarrito.costoUsd.toFixed(2)),
      })
      .select('id')
      .single();

    if (ventaError || !ventaCreada) {
      setProcesandoVenta(false);
      setMensaje({ texto: `Error al registrar venta: ${ventaError?.message || 'sin respuesta'}`, tipo: 'error' });
      return;
    }

    const detalles = carrito.map((item) => ({
      venta_id: ventaCreada.id,
      producto_id: item.producto.id,
      cantidad: item.cantidad,
      precio_unitario_usd: item.producto.precio_venta_usd,
      costo_unitario_usd: item.producto.costo_compra_usd,
    }));

    const { error: detalleError } = await supabase.from('detalle_ventas').insert(detalles);
    setProcesandoVenta(false);

    if (detalleError) {
      setMensaje({ texto: `Venta creada, pero falló el detalle: ${detalleError.message}`, tipo: 'error' });
      return;
    }

    setCarrito([]);
    setClienteNombre('');
    setClienteRifTelefono('');
    setEstadoPago('Pagado');
    setMensaje({
      texto:
        estadoPago === 'Pendiente'
          ? `Venta a crédito registrada por $${totalesCarrito.totalUsd.toFixed(2)}.`
          : `Venta cobrada por $${totalesCarrito.totalUsd.toFixed(2)} (Bs. ${totalesCarrito.totalBs.toFixed(2)}).`,
      tipo: 'ok',
    });
    await cargarDatos();
  }

  async function handleMarcarVentaPagada(ventaId: string) {
    const { error } = await supabase
      .from('ventas')
      .update({ estado_pago: 'Pagado' })
      .eq('id', ventaId);

    if (error) {
      setMensaje({ texto: `No se pudo actualizar el pago: ${error.message}`, tipo: 'error' });
      return;
    }

    setMensaje({ texto: 'Cuenta por cobrar marcada como Pagada.', tipo: 'ok' });
    await cargarDatos();
  }

  async function handleCrearGasto(e: FormEvent) {
    e.preventDefault();
    setMensaje(null);

    const monto = Number(montoGastoUsd);
    if (!conceptoGasto.trim() || monto <= 0) {
      setMensaje({ texto: 'Indica un concepto y un monto en USD mayor a 0.', tipo: 'error' });
      return;
    }

    setGuardandoGasto(true);
    const { error } = await supabase.from('gastos').insert({
      concepto: `${conceptoGasto.trim()} [${operadorActual.trim() || 'Operador'}]`,
      categoria: categoriaGasto.trim() || 'General',
      monto_usd: Number(monto.toFixed(2)),
      metodo_pago: metodoPagoGasto,
      fecha: fechaGasto,
    });
    setGuardandoGasto(false);

    if (error) {
      setMensaje({ texto: `No se pudo registrar el gasto: ${error.message}`, tipo: 'error' });
      return;
    }

    setConceptoGasto('');
    setMontoGastoUsd('');
    setMensaje({ texto: 'Gasto registrado en caja.', tipo: 'ok' });
    await cargarDatos();
  }

  const ventasFiltradas = useMemo(() => {
    return ventas.filter((v) => {
      const fechaVentaLocal = v.creado_en ? new Date(v.creado_en).toLocaleDateString('en-CA') : '';
      const coincideFecha = !fechaFiltro || fechaVentaLocal === fechaFiltro;
      const coincideMetodo = metodoFiltro === 'Todos' || v.metodo_pago === metodoFiltro;
      return coincideFecha && coincideMetodo;
    });
  }, [ventas, fechaFiltro, metodoFiltro]);

  const gastosFiltrados = useMemo(() => {
    return gastos.filter((g) => {
      const coincideFecha = !fechaFiltro || g.fecha === fechaFiltro;
      const coincideMetodo = metodoFiltro === 'Todos' || g.metodo_pago === metodoFiltro;
      return coincideFecha && coincideMetodo;
    });
  }, [gastos, fechaFiltro, metodoFiltro]);

  const productosFiltrados = useMemo(() => {
    const q = busquedaProducto.trim().toLowerCase();
    if (!q) return productos;
    return productos.filter(
      (p) =>
        p.nombre.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        p.categoria.toLowerCase().includes(q)
    );
  }, [productos, busquedaProducto]);

  const resumenContable = useMemo(() => {
    const ventasCobradas = ventasFiltradas.filter((v) => v.estado_pago === 'Pagado');
    const ventasPendientes = ventasFiltradas.filter((v) => v.estado_pago !== 'Pagado');

    const ventasUsd = ventasCobradas.reduce((acc, v) => acc + Number(v.total_usd || 0), 0);
    const ventasBs = ventasCobradas.reduce((acc, v) => acc + Number(v.total_bs || 0), 0);
    const porCobrarUsd = ventasPendientes.reduce((acc, v) => acc + Number(v.total_usd || 0), 0);
    const gananciaBrutaUsd = ventasCobradas.reduce((acc, v) => acc + Number(v.ganancia_neta_usd || 0), 0);
    const gastosUsd = gastosFiltrados.reduce((acc, g) => acc + Number(g.monto_usd || 0), 0);
    const utilidadNetaUsd = gananciaBrutaUsd - gastosUsd;

    return {
      ventasUsd,
      ventasBs,
      porCobrarUsd,
      cantPendientes: ventasPendientes.length,
      gananciaBrutaUsd,
      gastosUsd,
      utilidadNetaUsd,
    };
  }, [ventasFiltradas, gastosFiltrados]);

  const alertasStock = productos.filter((p) => p.stock_actual <= p.stock_minimo);
  const faltantesDetectados = movimientos.filter(
    (m) => (m.tipo === 'conteo_fisico' && m.cantidad < 0) || m.tipo === 'merma'
  );

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Barra Superior Corporativa */}
      <header style={{ background: 'var(--bg-header)', color: '#ffffff', padding: '1rem 1.25rem', borderBottom: '1px solid #1e293b' }}>
        <div style={{ maxWidth: '1160px', margin: '0 auto', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '1.35rem', letterSpacing: '-0.01em' }}>{nombreNegocio}</h1>
              <span className={`badge ${esDueno ? 'badge-green' : 'badge-blue'}`}>
                {esDueno ? 'Modo Dueño' : 'Modo Empleado'}
              </span>
            </div>
            <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '0.25rem' }}>
              Tasa del día: <strong style={{ color: '#f8fafc' }}>Bs. {tasaBs.toFixed(2)} / USD</strong> · ERP & Control de Inventario
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
            <input
              type="text"
              value={operadorActual}
              onChange={(e) => setOperadorActual(e.target.value)}
              placeholder="Cajero / Operador"
              style={{ width: '155px', background: '#1e293b', color: '#ffffff', borderColor: '#334155' }}
            />

            {!esDueno ? (
              <form onSubmit={handleDesbloquearDueno} style={{ display: 'flex', gap: '0.4rem' }}>
                <input
                  type="password"
                  placeholder="PIN Dueño"
                  value={pinIngresado}
                  onChange={(e) => setPinIngresado(e.target.value)}
                  style={{ width: '115px', background: '#1e293b', color: '#ffffff', borderColor: '#334155' }}
                />
                <button type="submit" className="btn-primary">Desbloquear</button>
              </form>
            ) : (
              <button type="button" className="btn-danger-outline" onClick={() => setEsDueno(false)}>
                Bloquear Dueño
              </button>
            )}
          </div>
        </div>
      </header>

      <main style={{ maxWidth: '1160px', width: '100%', margin: '1.25rem auto', padding: '0 1rem', flex: 1 }}>
        {/* Navegación por Pestañas (Responsiva para móvil y PC) */}
        <nav style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            onClick={() => setVista('pos')}
            className={vista === 'pos' ? 'btn-primary' : 'btn-secondary'}
          >
            Punto de Venta {carrito.length > 0 ? `(${carrito.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setVista('inventario')}
            className={vista === 'inventario' ? 'btn-primary' : 'btn-secondary'}
          >
            Inventario {alertasStock.length > 0 ? `· ${alertasStock.length} bajos` : ''}
          </button>
          <button
            type="button"
            onClick={() => setVista('caja')}
            className={vista === 'caja' ? 'btn-primary' : 'btn-secondary'}
          >
            Caja y Créditos {resumenContable.cantPendientes > 0 ? `(${resumenContable.cantPendientes})` : ''}
          </button>
          {esDueno && (
            <button
              type="button"
              onClick={() => setVista('config')}
              className={vista === 'config' ? 'btn-primary' : 'btn-secondary'}
            >
              Configuración Negocio
            </button>
          )}
        </nav>

        {/* Tarjetas KPI de Resumen */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
          <div className="card">
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>VENTAS COBRADAS</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '0.2rem' }}>${resumenContable.ventasUsd.toFixed(2)}</div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Bs. {resumenContable.ventasBs.toFixed(2)}</div>
          </div>

          <div className="card" style={{ borderLeft: '4px solid #f59e0b' }}>
            <div style={{ fontSize: '0.8rem', color: '#92400e', fontWeight: 600 }}>POR COBRAR (CRÉDITO)</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#b45309', marginTop: '0.2rem' }}>
              ${resumenContable.porCobrarUsd.toFixed(2)}
            </div>
            <div style={{ fontSize: '0.85rem', color: '#92400e' }}>{resumenContable.cantPendientes} factura(s) pendiente(s)</div>
          </div>

          <div className="card">
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>GASTOS OPERATIVOS</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--danger)', marginTop: '0.2rem' }}>
              ${resumenContable.gastosUsd.toFixed(2)}
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{gastosFiltrados.length} registro(s)</div>
          </div>

          {esDueno && (
            <div className="card" style={{ borderLeft: '4px solid #16a34a' }}>
              <div style={{ fontSize: '0.8rem', color: '#166534', fontWeight: 600 }}>UTILIDAD NETA REAL</div>
              <div
                style={{
                  fontSize: '1.45rem',
                  fontWeight: 800,
                  color: resumenContable.utilidadNetaUsd >= 0 ? 'var(--success)' : 'var(--danger)',
                  marginTop: '0.2rem',
                }}
              >
                ${resumenContable.utilidadNetaUsd.toFixed(2)}
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Margen bruto: ${resumenContable.gananciaBrutaUsd.toFixed(2)}
              </div>
            </div>
          )}
        </section>

        {/* Alertas y Notificaciones */}
        {alertasStock.length > 0 && (
          <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', padding: '0.75rem 1rem', borderRadius: '10px', marginBottom: '1rem', fontSize: '0.9rem' }}>
            <strong>Alerta de reposición ({alertasStock.length}):</strong>{' '}
            {alertasStock.map((p) => `${p.nombre} (${p.stock_actual}/${p.stock_minimo})`).join(' · ')}
          </div>
        )}

        {mensaje && (
          <div
            style={{
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              marginBottom: '1rem',
              fontSize: '0.92rem',
              background: mensaje.tipo === 'error' ? '#fef2f2' : mensaje.tipo === 'ok' ? '#f0fdf4' : '#eff6ff',
              border: `1px solid ${mensaje.tipo === 'error' ? '#fca5a5' : mensaje.tipo === 'ok' ? '#86efac' : '#bfdbfe'}`,
              color: mensaje.tipo === 'error' ? '#991b1b' : mensaje.tipo === 'ok' ? '#166534' : '#1e40af',
            }}
          >
            {mensaje.texto}
          </div>
        )}

        {/* VISTA 1: PUNTO DE VENTA B2B */}
        {vista === 'pos' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
            <section className="card">
              <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>1. Selección de Productos</h2>
              <form onSubmit={handleAgregarAlCarrito} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.85rem', fontWeight: 600 }}>
                  Producto disponible
                  <select
                    value={productoSeleccionadoId}
                    onChange={(e) => setProductoSeleccionadoId(e.target.value)}
                  >
                    {productos.map((p) => (
                      <option key={p.id} value={p.id} disabled={p.stock_actual <= 0}>
                        {p.nombre} — ${p.precio_venta_usd.toFixed(2)} (Stock: {p.stock_actual})
                      </option>
                    ))}
                  </select>
                </label>

                <div style={{ display: 'flex', gap: '0.6rem' }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.85rem', fontWeight: 600, width: '110px' }}>
                    Cantidad
                    <input
                      type="number"
                      min="1"
                      value={cantidadVenta}
                      onChange={(e) => setCantidadVenta(e.target.value)}
                    />
                  </label>
                  <div style={{ display: 'flex', alignItems: 'flex-end', flex: 1 }}>
                    <button type="submit" className="btn-primary" style={{ width: '100%' }}>
                      + Agregar al pedido
                    </button>
                  </div>
                </div>
              </form>

              <hr style={{ border: 0, borderTop: '1px solid #e2e8f0', margin: '1.25rem 0' }} />

              <h3 style={{ marginTop: 0, fontSize: '1rem' }}>2. Datos del Cliente y Pago</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                <input
                  type="text"
                  placeholder="Cliente o Empresa (ej. Inversiones El Sol)"
                  value={clienteNombre}
                  onChange={(e) => setClienteNombre(e.target.value)}
                />
                <input
                  type="text"
                  placeholder="RIF o Teléfono (ej. J-12345678-9)"
                  value={clienteRifTelefono}
                  onChange={(e) => setClienteRifTelefono(e.target.value)}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                  <select value={estadoPago} onChange={(e) => setEstadoPago(e.target.value as 'Pagado' | 'Pendiente')}>
                    <option value="Pagado">Pagado al momento</option>
                    <option value="Pendiente">Pendiente / Crédito</option>
                  </select>
                  {estadoPago === 'Pagado' && (
                    <select value={metodoPago} onChange={(e) => setMetodoPago(e.target.value)}>
                      <option value="Pago Móvil">Pago Móvil</option>
                      <option value="Efectivo USD">Efectivo USD</option>
                      <option value="Transferencia">Transferencia</option>
                      <option value="Punto de Venta">Punto de Venta</option>
                      <option value="Zelle">Zelle</option>
                    </select>
                  )}
                </div>
              </div>
            </section>

            <section className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Resumen de Factura / Pedido</h2>
                {carrito.length > 0 && (
                  <button type="button" className="btn-secondary" onClick={() => setCarrito([])}>
                    Vaciar
                  </button>
                )}
              </div>

              {carrito.length === 0 ? (
                <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-muted)', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1' }}>
                  El carrito está vacío. Agrega productos desde el panel izquierdo para calcular el total en USD y Bs.
                </div>
              ) : (
                <div className="table-wrapper" style={{ marginBottom: '1rem' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th>Cant.</th>
                        <th>USD</th>
                        <th>Bs.</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {carrito.map((item) => {
                        const subUsd = item.cantidad * item.producto.precio_venta_usd;
                        return (
                          <tr key={item.producto.id}>
                            <td>
                              <strong>{item.producto.nombre}</strong>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                ${item.producto.precio_venta_usd.toFixed(2)} c/u
                              </div>
                            </td>
                            <td>{item.cantidad}</td>
                            <td><strong>${subUsd.toFixed(2)}</strong></td>
                            <td>Bs. {(subUsd * tasaBs).toFixed(2)}</td>
                            <td>
                              <button type="button" className="btn-secondary" onClick={() => handleQuitarItem(item.producto.id)}>
                                Quitar
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0', marginTop: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Total en Dólares:</span>
                  <strong style={{ fontSize: '1.25rem' }}>${totalesCarrito.totalUsd.toFixed(2)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Total en Bolívares (Tasa {tasaBs}):</span>
                  <strong style={{ fontSize: '1.1rem', color: '#1e40af' }}>Bs. {totalesCarrito.totalBs.toFixed(2)}</strong>
                </div>
                {esDueno && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--success)', paddingTop: '0.35rem', borderTop: '1px solid #e2e8f0' }}>
                    <span>Ganancia neta estimada:</span>
                    <strong>+${totalesCarrito.gananciaUsd.toFixed(2)}</strong>
                  </div>
                )}

                <button
                  type="button"
                  className="btn-success"
                  onClick={handleRegistrarVenta}
                  disabled={procesandoVenta || carrito.length === 0}
                  style={{ width: '100%', marginTop: '0.9rem', padding: '0.75rem', fontSize: '1rem' }}
                >
                  {procesandoVenta
                    ? 'Procesando operación...'
                    : estadoPago === 'Pendiente'
                    ? 'Registrar Venta a Crédito'
                    : 'Cobrar y Emitir Venta'}
                </button>
              </div>
            </section>
          </div>
        )}

        {/* VISTA 2: INVENTARIO Y AUDITORÍA ANTI-ROBO */}
        {vista === 'inventario' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {esDueno && (
              <section className="card" style={{ borderLeft: '4px solid #2563eb' }}>
                <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Control Anti-Robo: Reposición, Mermas y Conteo Físico</h2>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: 0 }}>
                  Todo ajuste queda grabado en la bitácora inmutable con motivo y responsable.
                </p>

                <form
                  onSubmit={handleRegistrarMovimiento}
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.65rem' }}
                >
                  <select value={movProductoId} onChange={(e) => setMovProductoId(e.target.value)}>
                    {productos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} (Sistema: {p.stock_actual})
                      </option>
                    ))}
                  </select>

                  <select value={movTipo} onChange={(e) => setMovTipo(e.target.value as 'entrada' | 'merma' | 'conteo_fisico')}>
                    <option value="entrada">+ Entrada / Reposición</option>
                    <option value="merma">- Merma / Dañado</option>
                    <option value="conteo_fisico">= Conteo físico en estante</option>
                  </select>

                  <input
                    type="number"
                    min="0"
                    placeholder={movTipo === 'conteo_fisico' ? 'Cantidad física contada' : 'Cantidad'}
                    value={movCantidad}
                    onChange={(e) => setMovCantidad(e.target.value)}
                    required
                  />

                  <input
                    type="text"
                    placeholder="Motivo obligatorio (ej. Factura #12)"
                    value={movMotivo}
                    onChange={(e) => setMovMotivo(e.target.value)}
                    required
                  />

                  <button type="submit" className="btn-primary" disabled={guardandoMovimiento}>
                    {guardandoMovimiento ? 'Guardando...' : 'Registrar movimiento'}
                  </button>
                </form>
              </section>
            )}

            <section className="card">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                  Catálogo de Productos ({productosFiltrados.length})
                </h2>
                <input
                  type="search"
                  placeholder="Buscar por nombre, SKU o categoría..."
                  value={busquedaProducto}
                  onChange={(e) => setBusquedaProducto(e.target.value)}
                  style={{ minWidth: '250px' }}
                />
              </div>

              {esDueno && (
                <form
                  onSubmit={handleCrearProducto}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
                    gap: '0.65rem',
                    padding: '0.9rem',
                    background: '#f8fafc',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    marginBottom: '1.25rem',
                  }}
                >
                  <input type="text" placeholder="SKU (opcional)" value={sku} onChange={(e) => setSku(e.target.value)} />
                  <input type="text" placeholder="Nombre producto *" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
                  <input type="text" placeholder="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value)} />
                  <input type="number" step="0.01" min="0" placeholder="Costo USD" value={costoCompra} onChange={(e) => setCostoCompra(e.target.value)} />
                  <input type="number" step="0.01" min="0" placeholder="Precio venta USD" value={precioVenta} onChange={(e) => setPrecioVenta(e.target.value)} />
                  <input type="number" min="0" placeholder="Stock inicial" value={stockActual} onChange={(e) => setStockActual(e.target.value)} />
                  <input type="number" min="0" placeholder="Stock mínimo" value={stockMinimo} onChange={(e) => setStockMinimo(e.target.value)} />
                  <button type="submit" className="btn-success" disabled={guardando}>
                    {guardando ? 'Guardando...' : '+ Crear producto'}
                  </button>
                </form>
              )}

              {cargando ? (
                <p>Cargando catálogo...</p>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>SKU</th>
                        <th>Producto</th>
                        <th>Categoría</th>
                        {esDueno && <th>Costo USD</th>}
                        <th>Venta USD</th>
                        <th>Venta Bs.</th>
                        <th>Stock</th>
                        {esDueno && <th>Precios</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {productosFiltrados.map((p) => {
                        const bajo = p.stock_actual <= p.stock_minimo;
                        const enEdicion = editandoPrecioId === p.id;
                        return (
                          <tr key={p.id} style={{ background: bajo ? '#fef2f2' : 'transparent' }}>
                            <td style={{ color: 'var(--text-muted)' }}>{p.sku ?? '—'}</td>
                            <td><strong>{p.nombre}</strong></td>
                            <td><span className="badge badge-blue">{p.categoria}</span></td>
                            {esDueno && (
                              <td>
                                {enEdicion ? (
                                  <input type="number" step="0.01" value={editCosto} onChange={(e) => setEditCosto(e.target.value)} style={{ width: '80px' }} />
                                ) : (
                                  `$${p.costo_compra_usd.toFixed(2)}`
                                )}
                              </td>
                            )}
                            <td>
                              {enEdicion ? (
                                <input type="number" step="0.01" value={editPrecio} onChange={(e) => setEditPrecio(e.target.value)} style={{ width: '80px' }} />
                              ) : (
                                <strong>${p.precio_venta_usd.toFixed(2)}</strong>
                              )}
                            </td>
                            <td style={{ color: 'var(--text-muted)' }}>
                              Bs. {(p.precio_venta_usd * tasaBs).toFixed(2)}
                            </td>
                            <td>
                              <span className={`badge ${bajo ? 'badge-red' : 'badge-green'}`}>
                                {p.stock_actual} unid.
                              </span>
                            </td>
                            {esDueno && (
                              <td>
                                {enEdicion ? (
                                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                                    <button type="button" className="btn-success" onClick={() => guardarEdicionPrecio(p.id)}>Guardar</button>
                                    <button type="button" className="btn-secondary" onClick={() => setEditandoPrecioId(null)}>Cancelar</button>
                                  </div>
                                ) : (
                                  <button type="button" className="btn-secondary" onClick={() => iniciarEdicionPrecio(p)}>
                                    Editar precio
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {esDueno && (
              <section className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Bitácora Inmutable de Auditoría ({movimientos.length})</h2>
                  {faltantesDetectados.length > 0 && (
                    <span className="badge badge-red">{faltantesDetectados.length} merma(s) o faltante(s)</span>
                  )}
                </div>
                <div className="table-wrapper" style={{ maxHeight: '280px' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Producto</th>
                        <th>Tipo</th>
                        <th>Stock</th>
                        <th>Dif.</th>
                        <th>Motivo / Responsable</th>
                      </tr>
                    </thead>
                    <tbody>
                      {movimientos.map((m) => {
                        const esFaltante = m.cantidad < 0;
                        return (
                          <tr key={m.id} style={{ background: esFaltante ? '#fef2f2' : 'transparent' }}>
                            <td style={{ fontSize: '0.82rem' }}>{new Date(m.creado_en).toLocaleString()}</td>
                            <td><strong>{m.productos?.nombre || 'Producto'}</strong></td>
                            <td>{m.tipo}</td>
                            <td>{m.stock_anterior} → {m.stock_nuevo}</td>
                            <td style={{ fontWeight: 700, color: esFaltante ? 'var(--danger)' : 'var(--success)' }}>
                              {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                            </td>
                            <td style={{ fontSize: '0.85rem' }}>{m.motivo} · <em>{m.responsable}</em></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}

        {/* VISTA 3: CAJA, GASTOS Y CUENTAS POR COBRAR */}
        {vista === 'caja' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <section className="card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.85rem' }}>
              <strong>Filtros de Cierre:</strong>
              <label style={{ fontSize: '0.9rem' }}>
                Fecha:{' '}
                <input type="date" value={fechaFiltro} onChange={(e) => setFechaFiltro(e.target.value)} />
              </label>
              <label style={{ fontSize: '0.9rem' }}>
                Método:{' '}
                <select value={metodoFiltro} onChange={(e) => setMetodoFiltro(e.target.value)}>
                  <option value="Todos">Todos</option>
                  <option value="Pago Móvil">Pago Móvil</option>
                  <option value="Efectivo USD">Efectivo USD</option>
                  <option value="Transferencia">Transferencia</option>
                  <option value="Punto de Venta">Punto de Venta</option>
                  <option value="Zelle">Zelle</option>
                  <option value="Crédito">Crédito</option>
                </select>
              </label>
              {(fechaFiltro || metodoFiltro !== 'Todos') && (
                <button type="button" className="btn-secondary" onClick={() => { setFechaFiltro(''); setMetodoFiltro('Todos'); }}>
                  Ver todo
                </button>
              )}
            </section>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
              <section className="card">
                <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Gastos Operativos ({gastosFiltrados.length})</h2>
                <form
                  onSubmit={handleCrearGasto}
                  style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', marginBottom: '1rem' }}
                >
                  <input
                    type="text"
                    placeholder="Concepto (ej. Pago internet)"
                    value={conceptoGasto}
                    onChange={(e) => setConceptoGasto(e.target.value)}
                    required
                    style={{ gridColumn: '1 / -1' }}
                  />
                  <input
                    type="text"
                    placeholder="Categoría"
                    value={categoriaGasto}
                    onChange={(e) => setCategoriaGasto(e.target.value)}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="Monto USD *"
                    value={montoGastoUsd}
                    onChange={(e) => setMontoGastoUsd(e.target.value)}
                    required
                  />
                  <select value={metodoPagoGasto} onChange={(e) => setMetodoPagoGasto(e.target.value)}>
                    <option value="Efectivo USD">Efectivo USD</option>
                    <option value="Pago Móvil">Pago Móvil</option>
                    <option value="Transferencia">Transferencia</option>
                    <option value="Zelle">Zelle</option>
                  </select>
                  <input type="date" value={fechaGasto} onChange={(e) => setFechaGasto(e.target.value)} />
                  <button type="submit" className="btn-primary" disabled={guardandoGasto} style={{ gridColumn: '1 / -1' }}>
                    {guardandoGasto ? 'Guardando...' : '+ Registrar Gasto'}
                  </button>
                </form>

                {gastosFiltrados.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', marginBottom: 0 }}>No hay gastos para mostrar con este filtro.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {gastosFiltrados.map((g) => (
                      <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0.75rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                        <div>
                          <strong>{g.concepto}</strong>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            {g.categoria} · {g.metodo_pago} · {g.fecha}
                          </div>
                        </div>
                        <strong style={{ color: 'var(--danger)' }}>-${Number(g.monto_usd).toFixed(2)}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="card">
                <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Ventas y Cuentas por Cobrar ({ventasFiltradas.length})</h2>
                {ventasFiltradas.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', marginBottom: 0 }}>No hay ventas para mostrar con este filtro.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                    {ventasFiltradas.map((v) => {
                      const pendiente = v.estado_pago !== 'Pagado';
                      return (
                        <div
                          key={v.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '0.75rem',
                            padding: '0.7rem 0.85rem',
                            borderRadius: '8px',
                            border: `1px solid ${pendiente ? '#fcd34d' : '#e2e8f0'}`,
                            background: pendiente ? '#fffbeb' : '#f8fafc',
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                              <strong>{v.cliente_nombre || 'Cliente Mostrador'}</strong>
                              <span className={`badge ${pendiente ? 'badge-amber' : 'badge-green'}`}>
                                {pendiente ? 'Por cobrar' : 'Pagado'}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                              {v.cliente_rif_telefono ? `${v.cliente_rif_telefono} · ` : ''}
                              {v.metodo_pago} · {new Date(v.creado_en).toLocaleDateString()}
                            </div>
                          </div>

                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontWeight: 800 }}>${Number(v.total_usd).toFixed(2)}</div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Bs. {Number(v.total_bs).toFixed(2)}</div>
                            {pendiente && (
                              <button
                                type="button"
                                className="btn-success"
                                onClick={() => handleMarcarVentaPagada(v.id)}
                                style={{ marginTop: '0.35rem', padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                              >
                                Cobrar ahora
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* VISTA 4: CONFIGURACIÓN DEL NEGOCIO (SOLO DUEÑO) */}
        {vista === 'config' && esDueno && (
          <section className="card" style={{ maxWidth: '520px' }}>
            <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>Configuración del Comercio</h2>
            <form onSubmit={handleGuardarConfiguracion} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.85rem', fontWeight: 600 }}>
                Nombre comercial de la tienda
                <input
                  type="text"
                  value={nombreNegocio}
                  onChange={(e) => setNombreNegocio(e.target.value)}
                  required
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.85rem', fontWeight: 600 }}>
                Tasa de cambio activa (Bs. por 1 USD)
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={tasaBs}
                  onChange={(e) => setTasaBs(Number(e.target.value))}
                  required
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.85rem', fontWeight: 600 }}>
                PIN de seguridad del Dueño
                <input
                  type="text"
                  value={nuevoPinAdmin}
                  onChange={(e) => setNuevoPinAdmin(e.target.value)}
                  required
                />
              </label>

              <button type="submit" className="btn-primary">
                Guardar configuración
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}