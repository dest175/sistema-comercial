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

export default function App() {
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
  const [mensaje, setMensaje] = useState<string | null>(null);

  // Filtros de caja (ventas y gastos)
  const [fechaFiltro, setFechaFiltro] = useState('');
  const [metodoFiltro, setMetodoFiltro] = useState('Todos');

  // Formulario nuevo producto (solo Dueño)
  const [sku, setSku] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('Víveres');
  const [costoCompra, setCostoCompra] = useState('');
  const [precioVenta, setPrecioVenta] = useState('');
  const [stockActual, setStockActual] = useState('');
  const [stockMinimo, setStockMinimo] = useState('5');

  // Edición de precios (solo Dueño — el stock NO se edita libremente aquí)
  const [editandoPrecioId, setEditandoPrecioId] = useState<string | null>(null);
  const [editCosto, setEditCosto] = useState('');
  const [editPrecio, setEditPrecio] = useState('');

  // Formulario Movimiento / Auditoría de Inventario (solo Dueño)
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
  const [fechaGasto, setFechaGasto] = useState(() => new Date().toISOString().slice(0, 10));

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
        .limit(50),
      supabase
        .from('gastos')
        .select('id, concepto, categoria, monto_usd, metodo_pago, fecha')
        .order('fecha', { ascending: false })
        .limit(50),
      supabase
        .from('movimientos_inventario')
        .select('id, producto_id, tipo, cantidad, stock_anterior, stock_nuevo, motivo, responsable, creado_en, productos(nombre, sku)')
        .order('creado_en', { ascending: false })
        .limit(30),
    ]);

    if (prodError) {
      setMensaje(`Error al cargar inventario: ${prodError.message}`);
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
      setMensaje('Modo Dueño activado. Controles de inventario y precios habilitados.');
    } else {
      setMensaje('PIN incorrecto. Acceso denegado.');
    }
  }

  async function handleGuardarConfiguracion() {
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
      setMensaje(`Error al guardar configuración: ${error.message}`);
    } else {
      setPinAdminGuardado(pinFinal);
      setMensaje(`Configuración guardada: ${nombreNegocio.trim()} · Tasa Bs. ${tasaBs.toFixed(2)} / USD.`);
    }
  }

  async function handleCrearProducto(e: FormEvent) {
    e.preventDefault();
    if (!esDueno) return;
    setMensaje(null);

    if (!nombre.trim()) {
      setMensaje('Escribe el nombre del producto.');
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
      setMensaje(`No se pudo guardar: ${error.message}`);
      return;
    }

    setSku('');
    setNombre('');
    setCostoCompra('');
    setPrecioVenta('');
    setStockActual('');
    setStockMinimo('5');
    setMensaje('Producto creado y registrado en bitácora.');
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
      setMensaje(`Error al actualizar precios: ${error.message}`);
      return;
    }

    setEditandoPrecioId(null);
    setMensaje('Precios actualizados (el stock solo cambia mediante movimientos auditados o ventas).');
    await cargarDatos();
  }

  async function handleRegistrarMovimiento(e: FormEvent) {
    e.preventDefault();
    if (!esDueno) return;
    setMensaje(null);

    const prod = productos.find((p) => p.id === movProductoId);
    const cant = Math.floor(Number(movCantidad));

    if (!prod) {
      setMensaje('Selecciona un producto.');
      return;
    }
    if (!movMotivo.trim()) {
      setMensaje('Debes escribir un motivo obligatorio para la bitácora.');
      return;
    }
    if (Number.isNaN(cant) || cant < 0 || (movTipo !== 'conteo_fisico' && cant <= 0)) {
      setMensaje('Ingresa una cantidad válida.');
      return;
    }

    const stockAnterior = prod.stock_actual;
    let stockNuevo = stockAnterior;
    let cantidadRegistrada = cant;

    if (movTipo === 'entrada') {
      stockNuevo = stockAnterior + cant;
    } else if (movTipo === 'merma') {
      if (cant > stockAnterior) {
        setMensaje(`No puedes registrar merma de ${cant} si solo hay ${stockAnterior} en sistema.`);
        return;
      }
      stockNuevo = stockAnterior - cant;
      cantidadRegistrada = -cant;
    } else if (movTipo === 'conteo_fisico') {
      stockNuevo = cant;
      cantidadRegistrada = cant - stockAnterior; // Negativo = faltante detectado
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
      setMensaje(`Error al registrar movimiento: ${error.message}`);
      return;
    }

    setMovCantidad('');
    setMovMotivo('');
    setMensaje(
      movTipo === 'conteo_fisico' && cantidadRegistrada < 0
        ? `Conteo físico guardado. ALERTA: Faltante detectado de ${Math.abs(cantidadRegistrada)} unidad(es) en ${prod.nombre}.`
        : `Movimiento (${movTipo}) registrado en bitácora para ${prod.nombre}.`
    );
    await cargarDatos();
  }

  function handleAgregarAlCarrito(e: FormEvent) {
    e.preventDefault();
    setMensaje(null);

    const producto = productos.find((p) => p.id === productoSeleccionadoId);
    const cant = Math.floor(Number(cantidadVenta));

    if (!producto) {
      setMensaje('Selecciona un producto.');
      return;
    }
    if (!cant || cant <= 0) {
      setMensaje('La cantidad debe ser mayor a 0.');
      return;
    }

    const existente = carrito.find((item) => item.producto.id === producto.id);
    const cantidadTotalDeseada = (existente?.cantidad || 0) + cant;

    if (cantidadTotalDeseada > producto.stock_actual) {
      setMensaje(`Stock insuficiente para ${producto.nombre}. Disponible: ${producto.stock_actual}.`);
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
      setMensaje('Agrega al menos un producto al carrito antes de registrar.');
      return;
    }

    setProcesandoVenta(true);
    setMensaje(null);

    const clienteEtiqueta = clienteNombre.trim() || 'Cliente Mostrador';
    const operadorEtiqueta = operadorActual.trim() || 'Sin identificar';

    const { data: ventaCreada, error: ventaError } = await supabase
      .from('ventas')
      .insert({
        cliente_nombre: `${clienteEtiqueta} [Atendido: ${operadorEtiqueta}]`,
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
      setMensaje(`Error al registrar venta: ${ventaError?.message || 'sin respuesta'}`);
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
      setMensaje(`Venta creada, pero falló el detalle: ${detalleError.message}`);
      return;
    }

    setCarrito([]);
    setClienteNombre('');
    setClienteRifTelefono('');
    setEstadoPago('Pagado');
    setMensaje(
      estadoPago === 'Pendiente'
        ? `Venta a crédito registrada por $${totalesCarrito.totalUsd.toFixed(2)}. Stock descontado.`
        : `Venta cobrada por $${totalesCarrito.totalUsd.toFixed(2)} (Bs. ${totalesCarrito.totalBs.toFixed(2)}).`
    );
    await cargarDatos();
  }

  async function handleMarcarVentaPagada(ventaId: string) {
    const { error } = await supabase
      .from('ventas')
      .update({ estado_pago: 'Pagado' })
      .eq('id', ventaId);

    if (error) {
      setMensaje(`No se pudo actualizar el pago: ${error.message}`);
      return;
    }

    setMensaje('Cuenta por cobrar marcada como Pagada.');
    await cargarDatos();
  }

  async function handleCrearGasto(e: FormEvent) {
    e.preventDefault();
    setMensaje(null);

    const monto = Number(montoGastoUsd);
    if (!conceptoGasto.trim() || monto <= 0) {
      setMensaje('Indica un concepto y un monto en USD mayor a 0.');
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
      setMensaje(`No se pudo registrar el gasto: ${error.message}`);
      return;
    }

    setConceptoGasto('');
    setMontoGastoUsd('');
    setMensaje('Gasto registrado en contaduría.');
    await cargarDatos();
  }

  const ventasFiltradas = useMemo(() => {
    return ventas.filter((v) => {
      const fechaVenta = v.creado_en ? v.creado_en.slice(0, 10) : '';
      const coincideFecha = !fechaFiltro || fechaVenta === fechaFiltro;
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

  const resumenContable = useMemo(() => {
    const ventasCobradas = ventasFiltradas.filter((v) => v.estado_pago === 'Pagado');
    const ventasPendientes = ventasFiltradas.filter((v) => v.estado_pago !== 'Pagado');

    const ventasUsd = ventasCobradas.reduce((acc, v) => acc + Number(v.total_usd || 0), 0);
    const ventasBs = ventasCobradas.reduce((acc, v) => acc + Number(v.total_bs || 0), 0);
    const porCobrarUsd = ventasPendientes.reduce((acc, v) => acc + Number(v.total_usd || 0), 0);
    const gananciaBrutaUsd = ventasCobradas.reduce((acc, v) => acc + Number(v.ganancia_neta_usd || 0), 0);
    const gastosUsd = gastosFiltrados.reduce((acc, g) => acc + Number(g.monto_usd || 0), 0);
    const utilidadNetaUsd = gananciaBrutaUsd - gastosUsd;

    return { ventasUsd, ventasBs, porCobrarUsd, gananciaBrutaUsd, gastosUsd, utilidadNetaUsd };
  }, [ventasFiltradas, gastosFiltrados]);

  const alertasStock = productos.filter((p) => p.stock_actual <= p.stock_minimo);
  const faltantesDetectados = movimientos.filter(
    (m) => (m.tipo === 'conteo_fisico' && m.cantidad < 0) || m.tipo === 'merma'
  );

  return (
    <main style={{ maxWidth: '1140px', margin: '2rem auto', padding: '0 1rem', fontFamily: 'system-ui, sans-serif' }}>
      {/* Cabecera y Control de Rol Anti-Robo */}
      <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '2px solid #e2e8f0' }}>
        <div>
          <h1 style={{ margin: 0 }}>{nombreNegocio}</h1>
          <span style={{ fontSize: '0.85rem', color: '#475569' }}>
            Tasa activa: <strong>Bs. {tasaBs.toFixed(2)} / USD</strong> · Rol actual:{' '}
            <strong style={{ color: esDueno ? '#15803d' : '#1d4ed8' }}>
              {esDueno ? 'MODO DUEÑO (Control total)' : 'MODO EMPLEADO (Stock protegido)'}
            </strong>
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
          <input
            type="text"
            value={operadorActual}
            onChange={(e) => setOperadorActual(e.target.value)}
            placeholder="Nombre operador/cajero"
            style={{ width: '160px' }}
          />

          {!esDueno ? (
            <form onSubmit={handleDesbloquearDueno} style={{ display: 'flex', gap: '0.4rem' }}>
              <input
                type="password"
                placeholder="PIN Dueño (1234)"
                value={pinIngresado}
                onChange={(e) => setPinIngresado(e.target.value)}
                style={{ width: '130px' }}
              />
              <button type="submit">Desbloquear Dueño</button>
            </form>
          ) : (
            <button type="button" onClick={() => setEsDueno(false)} style={{ background: '#fee2e2', border: '1px solid #ef4444' }}>
              Bloquear (Modo Empleado)
            </button>
          )}
        </div>
      </header>

      {/* Panel Configuración (Solo Dueño) */}
      {esDueno && (
        <section style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem', background: '#f0fdf4', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #86efac', marginBottom: '1rem' }}>
          <strong>Ajustes de Dueño:</strong>
          <input
            type="text"
            value={nombreNegocio}
            onChange={(e) => setNombreNegocio(e.target.value)}
            placeholder="Nombre del negocio"
            style={{ width: '180px' }}
          />
          <label>
            Tasa Bs:{' '}
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={tasaBs}
              onChange={(e) => setTasaBs(Number(e.target.value))}
              style={{ width: '85px' }}
            />
          </label>
          <label>
            PIN Admin:{' '}
            <input
              type="text"
              value={nuevoPinAdmin}
              onChange={(e) => setNuevoPinAdmin(e.target.value)}
              style={{ width: '75px' }}
            />
          </label>
          <button type="button" onClick={handleGuardarConfiguracion}>Guardar cambios</button>
        </section>
      )}

      {/* Filtros de caja */}
      <section style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', padding: '0.7rem 1rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', marginBottom: '1rem' }}>
        <strong>Cuadre / Filtros:</strong>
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
          <button type="button" onClick={() => { setFechaFiltro(''); setMetodoFiltro('Todos'); }}>
            Limpiar filtros
          </button>
        )}
      </section>

      {/* Resumen Contable */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
        <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.85rem', background: '#f8fafc' }}>
          <div style={{ fontSize: '0.85rem', color: '#475569' }}>Ventas Cobradas</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>${resumenContable.ventasUsd.toFixed(2)}</div>
          <div style={{ fontSize: '0.85rem', color: '#334155' }}>Bs. {resumenContable.ventasBs.toFixed(2)}</div>
        </div>
        <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.85rem', background: '#fffbeb' }}>
          <div style={{ fontSize: '0.85rem', color: '#92400e' }}>Por Cobrar (Crédito)</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#b45309' }}>${resumenContable.porCobrarUsd.toFixed(2)}</div>
        </div>
        {esDueno && (
          <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.85rem', background: '#f8fafc' }}>
            <div style={{ fontSize: '0.85rem', color: '#475569' }}>Ganancia Bruta Cobrada</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>${resumenContable.gananciaBrutaUsd.toFixed(2)}</div>
          </div>
        )}
        <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.85rem', background: '#f8fafc' }}>
          <div style={{ fontSize: '0.85rem', color: '#475569' }}>Gastos Operativos</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#b91c1c' }}>${resumenContable.gastosUsd.toFixed(2)}</div>
        </div>
        {esDueno && (
          <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.85rem', background: '#f8fafc' }}>
            <div style={{ fontSize: '0.85rem', color: '#475569' }}>Utilidad Neta Real</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: resumenContable.utilidadNetaUsd >= 0 ? '#15803d' : '#b91c1c' }}>
              ${resumenContable.utilidadNetaUsd.toFixed(2)}
            </div>
          </div>
        )}
      </section>

      {alertasStock.length > 0 && (
        <div style={{ background: '#fff4e5', border: '1px solid #f59e0b', padding: '0.75rem 1rem', borderRadius: '6px', marginBottom: '1rem' }}>
          <strong>Stock bajo ({alertasStock.length}):</strong>{' '}
          {alertasStock.map((p) => `${p.nombre} (${p.stock_actual}/${p.stock_minimo})`).join(', ')}
        </div>
      )}

      {mensaje && (
        <p style={{ padding: '0.65rem 0.9rem', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '6px' }}>
          {mensaje}
        </p>
      )}

      {/* Punto de Venta B2B */}
      <section style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '1rem', marginBottom: '2rem', background: '#ffffff' }}>
        <h2 style={{ marginTop: 0 }}>Punto de Venta / Facturación B2B</h2>

        <form onSubmit={handleAgregarAlCarrito} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '1rem' }}>
          <select
            value={productoSeleccionadoId}
            onChange={(e) => setProductoSeleccionadoId(e.target.value)}
            style={{ minWidth: '240px', flex: 1 }}
          >
            {productos.map((p) => (
              <option key={p.id} value={p.id} disabled={p.stock_actual <= 0}>
                {p.nombre} — ${p.precio_venta_usd.toFixed(2)} (Stock: {p.stock_actual})
              </option>
            ))}
          </select>

          <input
            type="number"
            min="1"
            value={cantidadVenta}
            onChange={(e) => setCantidadVenta(e.target.value)}
            style={{ width: '80px' }}
          />

          <button type="submit">Agregar al pedido</button>
        </form>

        {carrito.length > 0 && (
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                <th style={{ padding: '0.4rem' }}>Producto</th>
                <th style={{ padding: '0.4rem' }}>Cant.</th>
                <th style={{ padding: '0.4rem' }}>P. Unit. USD</th>
                <th style={{ padding: '0.4rem' }}>Subtotal USD</th>
                <th style={{ padding: '0.4rem' }}>Subtotal Bs.</th>
                <th style={{ padding: '0.4rem' }}></th>
              </tr>
            </thead>
            <tbody>
              {carrito.map((item) => {
                const subUsd = item.cantidad * item.producto.precio_venta_usd;
                return (
                  <tr key={item.producto.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.4rem' }}>{item.producto.nombre}</td>
                    <td style={{ padding: '0.4rem' }}>{item.cantidad}</td>
                    <td style={{ padding: '0.4rem' }}>${item.producto.precio_venta_usd.toFixed(2)}</td>
                    <td style={{ padding: '0.4rem' }}>${subUsd.toFixed(2)}</td>
                    <td style={{ padding: '0.4rem' }}>Bs. {(subUsd * tasaBs).toFixed(2)}</td>
                    <td style={{ padding: '0.4rem' }}>
                      <button type="button" onClick={() => handleQuitarItem(item.producto.id)}>Quitar</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
            <input
              type="text"
              placeholder="Cliente o Empresa"
              value={clienteNombre}
              onChange={(e) => setClienteNombre(e.target.value)}
            />
            <input
              type="text"
              placeholder="RIF o Teléfono"
              value={clienteRifTelefono}
              onChange={(e) => setClienteRifTelefono(e.target.value)}
            />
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

          <div style={{ textAlign: 'right' }}>
            <div><strong>Total USD:</strong> ${totalesCarrito.totalUsd.toFixed(2)}</div>
            <div><strong>Total Bs.:</strong> Bs. {totalesCarrito.totalBs.toFixed(2)}</div>
            {esDueno && (
              <div style={{ fontSize: '0.85rem', color: '#475569' }}>
                Ganancia estimada: ${totalesCarrito.gananciaUsd.toFixed(2)}
              </div>
            )}
          </div>

          <button type="button" onClick={handleRegistrarVenta} disabled={procesandoVenta || carrito.length === 0}>
            {procesandoVenta ? 'Procesando...' : estadoPago === 'Pendiente' ? 'Registrar a crédito' : 'Cobrar y registrar'}
          </button>
        </div>
      </section>

      {/* Control Anti-Robo de Inventario & Bitácora (Solo Dueño) */}
      {esDueno && (
        <section style={{ border: '1px solid #94a3b8', borderRadius: '8px', padding: '1rem', marginBottom: '2rem', background: '#f8fafc' }}>
          <h2 style={{ marginTop: 0 }}>Control de Inventario Anti-Robo (Reposición, Mermas y Conteo Físico)</h2>
          <p style={{ fontSize: '0.9rem', color: '#334155', marginTop: 0 }}>
            Todo cambio de stock queda grabado en bitácora inmutable con motivo y responsable. Si el conteo físico es menor al stock del sistema, se registra la diferencia como faltante.
          </p>

          <form
            onSubmit={handleRegistrarMovimiento}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: '0.65rem',
              marginBottom: '1rem',
            }}
          >
            <select value={movProductoId} onChange={(e) => setMovProductoId(e.target.value)}>
              {productos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} (Sistema: {p.stock_actual})
                </option>
              ))}
            </select>

            <select value={movTipo} onChange={(e) => setMovTipo(e.target.value as 'entrada' | 'merma' | 'conteo_fisico')}>
              <option value="entrada">+ Entrada / Reposición proveedor</option>
              <option value="merma">- Merma / Producto dañado</option>
              <option value="conteo_fisico">= Conteo físico en estante</option>
            </select>

            <input
              type="number"
              min="0"
              placeholder={movTipo === 'conteo_fisico' ? 'Cantidad real contada' : 'Cantidad'}
              value={movCantidad}
              onChange={(e) => setMovCantidad(e.target.value)}
              required
            />

            <input
              type="text"
              placeholder="Motivo obligatorio (ej. Factura #104 / Auditoría)"
              value={movMotivo}
              onChange={(e) => setMovMotivo(e.target.value)}
              required
            />

            <button type="submit" disabled={guardandoMovimiento}>
              {guardandoMovimiento ? 'Registrando...' : 'Registrar movimiento'}
            </button>
          </form>

          {faltantesDetectados.length > 0 && (
            <div style={{ background: '#fef2f2', border: '1px solid #f87171', padding: '0.6rem 0.9rem', borderRadius: '6px', marginBottom: '0.8rem', fontSize: '0.9rem' }}>
              <strong>Registros de mermas o faltantes en conteo ({faltantesDetectados.length}):</strong> revisa la bitácora abajo para auditar diferencias.
            </div>
          )}

          <div style={{ maxHeight: '220px', overflowY: 'auto', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #cbd5e1', textAlign: 'left', background: '#f1f5f9' }}>
                  <th style={{ padding: '0.45rem' }}>Fecha</th>
                  <th style={{ padding: '0.45rem' }}>Producto</th>
                  <th style={{ padding: '0.45rem' }}>Tipo</th>
                  <th style={{ padding: '0.45rem' }}>Anterior → Nuevo</th>
                  <th style={{ padding: '0.45rem' }}>Diferencia</th>
                  <th style={{ padding: '0.45rem' }}>Motivo / Responsable</th>
                </tr>
              </thead>
              <tbody>
                {movimientos.map((m) => {
                  const esFaltante = m.cantidad < 0;
                  return (
                    <tr key={m.id} style={{ borderBottom: '1px solid #e2e8f0', background: esFaltante ? '#fef2f2' : 'transparent' }}>
                      <td style={{ padding: '0.45rem' }}>{new Date(m.creado_en).toLocaleString()}</td>
                      <td style={{ padding: '0.45rem' }}>{m.productos?.nombre || 'Producto'}</td>
                      <td style={{ padding: '0.45rem' }}>{m.tipo}</td>
                      <td style={{ padding: '0.45rem' }}>{m.stock_anterior} → {m.stock_nuevo}</td>
                      <td style={{ padding: '0.45rem', fontWeight: 700, color: esFaltante ? '#b91c1c' : '#15803d' }}>
                        {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                      </td>
                      <td style={{ padding: '0.45rem' }}>{m.motivo} ({m.responsable})</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Inventario */}
      <section style={{ marginBottom: '2rem' }}>
        <h2>Inventario {esDueno ? '(Alta y Precios — Dueño)' : '(Solo lectura para empleados)'}</h2>

        {esDueno && (
          <form
            onSubmit={handleCrearProducto}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: '0.75rem',
              padding: '1rem',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              marginBottom: '1.5rem',
            }}
          >
            <input type="text" placeholder="SKU (ej. ARR-005)" value={sku} onChange={(e) => setSku(e.target.value)} />
            <input type="text" placeholder="Nombre del producto *" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
            <input type="text" placeholder="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value)} />
            <input type="number" step="0.01" min="0" placeholder="Costo USD" value={costoCompra} onChange={(e) => setCostoCompra(e.target.value)} />
            <input type="number" step="0.01" min="0" placeholder="Precio venta USD" value={precioVenta} onChange={(e) => setPrecioVenta(e.target.value)} />
            <input type="number" min="0" placeholder="Stock inicial" value={stockActual} onChange={(e) => setStockActual(e.target.value)} />
            <input type="number" min="0" placeholder="Stock mínimo" value={stockMinimo} onChange={(e) => setStockMinimo(e.target.value)} />
            <button type="submit" disabled={guardando}>
              {guardando ? 'Guardando...' : 'Agregar producto'}
            </button>
          </form>
        )}

        {cargando ? (
          <p>Cargando productos...</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #cbd5e1', textAlign: 'left' }}>
                <th style={{ padding: '0.5rem' }}>SKU</th>
                <th style={{ padding: '0.5rem' }}>Producto</th>
                <th style={{ padding: '0.5rem' }}>Categoría</th>
                {esDueno && <th style={{ padding: '0.5rem' }}>Costo USD</th>}
                <th style={{ padding: '0.5rem' }}>Venta USD</th>
                <th style={{ padding: '0.5rem' }}>Stock</th>
                {esDueno && <th style={{ padding: '0.5rem' }}>Precios</th>}
              </tr>
            </thead>
            <tbody>
              {productos.map((p) => {
                const bajo = p.stock_actual <= p.stock_minimo;
                const enEdicion = editandoPrecioId === p.id;
                return (
                  <tr
                    key={p.id}
                    style={{
                      borderBottom: '1px solid #e2e8f0',
                      background: bajo ? '#fef2f2' : 'transparent',
                    }}
                  >
                    <td style={{ padding: '0.5rem' }}>{p.sku ?? '—'}</td>
                    <td style={{ padding: '0.5rem' }}>{p.nombre}</td>
                    <td style={{ padding: '0.5rem' }}>{p.categoria}</td>
                    {esDueno && (
                      <td style={{ padding: '0.5rem' }}>
                        {enEdicion ? (
                          <input type="number" step="0.01" value={editCosto} onChange={(e) => setEditCosto(e.target.value)} style={{ width: '75px' }} />
                        ) : (
                          `$${p.costo_compra_usd.toFixed(2)}`
                        )}
                      </td>
                    )}
                    <td style={{ padding: '0.5rem' }}>
                      {enEdicion ? (
                        <input type="number" step="0.01" value={editPrecio} onChange={(e) => setEditPrecio(e.target.value)} style={{ width: '75px' }} />
                      ) : (
                        `$${p.precio_venta_usd.toFixed(2)}`
                      )}
                    </td>
                    <td style={{ padding: '0.5rem', fontWeight: bajo ? 700 : 400 }}>
                      {p.stock_actual} {bajo ? '(Bajo)' : ''}
                    </td>
                    {esDueno && (
                      <td style={{ padding: '0.5rem' }}>
                        {enEdicion ? (
                          <>
                            <button type="button" onClick={() => guardarEdicionPrecio(p.id)} style={{ marginRight: '0.35rem' }}>Guardar</button>
                            <button type="button" onClick={() => setEditandoPrecioId(null)}>Cancelar</button>
                          </>
                        ) : (
                          <button type="button" onClick={() => iniciarEdicionPrecio(p)}>Editar precio</button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* Gastos e Historial de Ventas */}
      {/* Gastos e Historial de Ventas */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.5rem' }}>
        <div>
          <h2>Gastos Operativos ({gastosFiltrados.length})</h2>
          <form
            onSubmit={handleCrearGasto}
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '0.6rem',
              padding: '0.9rem',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              marginBottom: '1rem',
              background: '#ffffff',
            }}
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
            <input
              type="date"
              value={fechaGasto}
              onChange={(e) => setFechaGasto(e.target.value)}
            />
            <button type="submit" disabled={guardandoGasto} style={{ gridColumn: '1 / -1' }}>
              {guardandoGasto ? 'Guardando...' : 'Registrar gasto'}
            </button>
          </form>

          <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.75rem', background: '#ffffff' }}>
            {gastosFiltrados.length === 0 ? (
              <p style={{ margin: 0, color: '#64748b' }}>No hay gastos para este filtro.</p>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {gastosFiltrados.map((g) => (
                  <li key={g.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0', borderBottom: '1px solid #e2e8f0' }}>
                    <span>
                      <strong>{g.concepto}</strong> ({g.categoria} · {g.metodo_pago} · {g.fecha})
                    </span>
                    <strong>${Number(g.monto_usd).toFixed(2)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div>
          <h2>Ventas & Cuentas por Cobrar ({ventasFiltradas.length})</h2>
          <div
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '0.9rem',
              background: '#ffffff',
            }}
          >
            {ventasFiltradas.length === 0 ? (
              <div style={{ color: '#64748b' }}>
                <p style={{ marginTop: 0 }}>No hay ventas registradas para mostrar con el filtro actual.</p>
                {(fechaFiltro || metodoFiltro !== 'Todos') && (
                  <button
                    type="button"
                    onClick={() => {
                      setFechaFiltro('');
                      setMetodoFiltro('Todos');
                    }}
                  >
                    Ver todas las ventas
                  </button>
                )}
              </div>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {ventasFiltradas.map((v) => {
                  const pendiente = v.estado_pago !== 'Pagado';
                  return (
                    <li
                      key={v.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.55rem',
                        borderBottom: '1px solid #e2e8f0',
                        borderRadius: '6px',
                        marginBottom: '0.35rem',
                        background: pendiente ? '#fffbeb' : '#f8fafc',
                      }}
                    >
                      <div>
                        <strong>{v.cliente_nombre || 'Cliente Mostrador'}</strong>
                        {v.cliente_rif_telefono ? ` (${v.cliente_rif_telefono})` : ''}
                        <div style={{ fontSize: '0.85rem', color: '#475569' }}>
                          {v.metodo_pago} · {pendiente ? 'Pendiente por cobrar' : 'Pagado'}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div><strong>${Number(v.total_usd).toFixed(2)}</strong></div>
                        <div style={{ fontSize: '0.8rem', color: '#475569' }}>Bs. {Number(v.total_bs).toFixed(2)}</div>
                        {pendiente && (
                          <button type="button" onClick={() => handleMarcarVentaPagada(v.id)} style={{ marginTop: '0.25rem' }}>
                            Marcar pagado
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>
         </main>
  );
}