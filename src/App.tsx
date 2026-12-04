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
  metodo_pago: string;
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

interface ItemCarrito {
  producto: Producto;
  cantidad: number;
}

export default function App() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [tasaBs, setTasaBs] = useState<number>(52.5);
  const [configId, setConfigId] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [procesandoVenta, setProcesandoVenta] = useState(false);
  const [guardandoGasto, setGuardandoGasto] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);

  // Formulario producto
  const [sku, setSku] = useState('');
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('Víveres');
  const [costoCompra, setCostoCompra] = useState('');
  const [precioVenta, setPrecioVenta] = useState('');
  const [stockActual, setStockActual] = useState('');
  const [stockMinimo, setStockMinimo] = useState('5');

  // Punto de venta
  const [productoSeleccionadoId, setProductoSeleccionadoId] = useState('');
  const [cantidadVenta, setCantidadVenta] = useState('1');
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const [clienteNombre, setClienteNombre] = useState('Cliente Mostrador');
  const [metodoPago, setMetodoPago] = useState('Pago Móvil');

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
    ] = await Promise.all([
      supabase
        .from('productos')
        .select('id, sku, nombre, categoria, costo_compra_usd, precio_venta_usd, stock_actual, stock_minimo')
        .order('creado_en', { ascending: false }),
      supabase
        .from('configuracion_negocio')
        .select('id, tasa_cambio_bs')
        .limit(1)
        .maybeSingle(),
      supabase
        .from('ventas')
        .select('id, cliente_nombre, metodo_pago, tasa_aplicada, total_usd, total_bs, costo_total_usd, ganancia_neta_usd, creado_en')
        .order('creado_en', { ascending: false })
        .limit(15),
      supabase
        .from('gastos')
        .select('id, concepto, categoria, monto_usd, metodo_pago, fecha')
        .order('fecha', { ascending: false })
        .limit(15),
    ]);

    if (prodError) {
      setMensaje(`Error al cargar inventario: ${prodError.message}`);
    } else {
      const lista = prodData || [];
      setProductos(lista);
      if (lista.length > 0 && !productoSeleccionadoId) {
        const primeroConStock = lista.find((p) => p.stock_actual > 0) || lista[0];
        setProductoSeleccionadoId(primeroConStock.id);
      }
    }

    if (!cfgError && cfgData) {
      setConfigId(cfgData.id);
      setTasaBs(Number(cfgData.tasa_cambio_bs) || 52.5);
    }

    if (!ventasError) {
      setVentas(ventasData || []);
    }

    if (!gastosError) {
      setGastos(gastosData || []);
    }

    setCargando(false);
  }

  useEffect(() => {
    cargarDatos();
  }, []);

  async function handleGuardarTasa() {
    if (!configId || tasaBs <= 0) return;
    const { error } = await supabase
      .from('configuracion_negocio')
      .update({ tasa_cambio_bs: tasaBs, actualizado_en: new Date().toISOString() })
      .eq('id', configId);

    if (error) {
      setMensaje(`Error al actualizar tasa: ${error.message}`);
    } else {
      setMensaje(`Tasa actualizada a Bs. ${tasaBs.toFixed(2)} / USD.`);
    }
  }

  async function handleCrearProducto(e: FormEvent) {
    e.preventDefault();
    setMensaje(null);

    if (!nombre.trim()) {
      setMensaje('Escribe el nombre del producto.');
      return;
    }

    setGuardando(true);
    const { error } = await supabase.from('productos').insert({
      sku: sku.trim() || null,
      nombre: nombre.trim(),
      categoria: categoria.trim() || 'General',
      costo_compra_usd: Number(costoCompra) || 0,
      precio_venta_usd: Number(precioVenta) || 0,
      stock_actual: Number(stockActual) || 0,
      stock_minimo: Number(stockMinimo) || 5,
    });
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
    setMensaje('Producto guardado en Supabase.');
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
      setMensaje('Agrega al menos un producto al carrito antes de cobrar.');
      return;
    }

    setProcesandoVenta(true);
    setMensaje(null);

    const { data: ventaCreada, error: ventaError } = await supabase
      .from('ventas')
      .insert({
        cliente_nombre: clienteNombre.trim() || 'Cliente Mostrador',
        metodo_pago: metodoPago,
        estado_pago: 'Pagado',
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
    setClienteNombre('Cliente Mostrador');
    setMensaje(
      `Venta registrada por $${totalesCarrito.totalUsd.toFixed(2)} (Bs. ${totalesCarrito.totalBs.toFixed(2)}). Stock actualizado.`
    );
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
      concepto: conceptoGasto.trim(),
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

  const resumenContable = useMemo(() => {
    const ventasUsd = ventas.reduce((acc, v) => acc + Number(v.total_usd || 0), 0);
    const ventasBs = ventas.reduce((acc, v) => acc + Number(v.total_bs || 0), 0);
    const gananciaBrutaUsd = ventas.reduce((acc, v) => acc + Number(v.ganancia_neta_usd || 0), 0);
    const gastosUsd = gastos.reduce((acc, g) => acc + Number(g.monto_usd || 0), 0);
    const utilidadNetaUsd = gananciaBrutaUsd - gastosUsd;
    return { ventasUsd, ventasBs, gananciaBrutaUsd, gastosUsd, utilidadNetaUsd };
  }, [ventas, gastos]);

  const alertasStock = productos.filter((p) => p.stock_actual <= p.stock_minimo);

  return (
    <main style={{ maxWidth: '1080px', margin: '2rem auto', padding: '0 1rem', fontFamily: 'system-ui, sans-serif' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
        <h1 style={{ margin: 0 }}>Sistema Comercial — Inventario, Ventas & Contaduría</h1>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#f8fafc', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
          <label htmlFor="tasa-input"><strong>Tasa Bs/USD:</strong></label>
          <input
            id="tasa-input"
            type="number"
            step="0.01"
            min="0.01"
            value={tasaBs}
            onChange={(e) => setTasaBs(Number(e.target.value))}
            style={{ width: '90px' }}
          />
          <button type="button" onClick={handleGuardarTasa}>Guardar tasa</button>
        </div>
      </header>

      {/* Resumen Contable */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
        <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.85rem', background: '#f8fafc' }}>
          <div style={{ fontSize: '0.85rem', color: '#475569' }}>Ventas (USD / Bs.)</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>${resumenContable.ventasUsd.toFixed(2)}</div>
          <div style={{ fontSize: '0.85rem', color: '#334155' }}>Bs. {resumenContable.ventasBs.toFixed(2)}</div>
        </div>
        <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.85rem', background: '#f8fafc' }}>
          <div style={{ fontSize: '0.85rem', color: '#475569' }}>Ganancia Bruta</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>${resumenContable.gananciaBrutaUsd.toFixed(2)}</div>
        </div>
        <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.85rem', background: '#f8fafc' }}>
          <div style={{ fontSize: '0.85rem', color: '#475569' }}>Gastos Operativos</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#b91c1c' }}>${resumenContable.gastosUsd.toFixed(2)}</div>
        </div>
        <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.85rem', background: '#f8fafc' }}>
          <div style={{ fontSize: '0.85rem', color: '#475569' }}>Utilidad Neta</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: resumenContable.utilidadNetaUsd >= 0 ? '#15803d' : '#b91c1c' }}>
            ${resumenContable.utilidadNetaUsd.toFixed(2)}
          </div>
        </div>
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

      {/* Punto de Venta */}
      <section style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '1rem', marginBottom: '2rem', background: '#ffffff' }}>
        <h2 style={{ marginTop: 0 }}>Punto de Venta</h2>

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

          <button type="submit">Agregar al carrito</button>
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
              placeholder="Cliente"
              value={clienteNombre}
              onChange={(e) => setClienteNombre(e.target.value)}
            />
            <select value={metodoPago} onChange={(e) => setMetodoPago(e.target.value)}>
              <option value="Pago Móvil">Pago Móvil</option>
              <option value="Efectivo USD">Efectivo USD</option>
              <option value="Transferencia">Transferencia</option>
              <option value="Punto de Venta">Punto de Venta</option>
              <option value="Zelle">Zelle</option>
            </select>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div><strong>Total USD:</strong> ${totalesCarrito.totalUsd.toFixed(2)}</div>
            <div><strong>Total Bs.:</strong> Bs. {totalesCarrito.totalBs.toFixed(2)}</div>
            <div style={{ fontSize: '0.85rem', color: '#475569' }}>
              Ganancia estimada: ${totalesCarrito.gananciaUsd.toFixed(2)}
            </div>
          </div>

          <button type="button" onClick={handleRegistrarVenta} disabled={procesandoVenta || carrito.length === 0}>
            {procesandoVenta ? 'Procesando...' : 'Cobrar y registrar venta'}
          </button>
        </div>
      </section>

      {/* Inventario */}
      <section style={{ marginBottom: '2rem' }}>
        <h2>Inventario</h2>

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

        {cargando ? (
          <p>Cargando productos...</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #cbd5e1', textAlign: 'left' }}>
                <th style={{ padding: '0.5rem' }}>SKU</th>
                <th style={{ padding: '0.5rem' }}>Producto</th>
                <th style={{ padding: '0.5rem' }}>Categoría</th>
                <th style={{ padding: '0.5rem' }}>Costo USD</th>
                <th style={{ padding: '0.5rem' }}>Venta USD</th>
                <th style={{ padding: '0.5rem' }}>Stock</th>
              </tr>
            </thead>
            <tbody>
              {productos.map((p) => {
                const bajo = p.stock_actual <= p.stock_minimo;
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
                    <td style={{ padding: '0.5rem' }}>${p.costo_compra_usd.toFixed(2)}</td>
                    <td style={{ padding: '0.5rem' }}>${p.precio_venta_usd.toFixed(2)}</td>
                    <td style={{ padding: '0.5rem', fontWeight: bajo ? 700 : 400 }}>
                      {p.stock_actual} {bajo ? '(Bajo)' : ''}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {/* Gastos e Historial de Ventas */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.5rem' }}>
        <div>
          <h2>Gastos Operativos</h2>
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

          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {gastos.map((g) => (
              <li key={g.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0', borderBottom: '1px solid #e2e8f0' }}>
                <span>
                  <strong>{g.concepto}</strong> ({g.categoria} · {g.fecha})
                </span>
                <strong>${Number(g.monto_usd).toFixed(2)}</strong>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2>Últimas Ventas</h2>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {ventas.map((v) => (
              <li key={v.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0', borderBottom: '1px solid #e2e8f0' }}>
                <span>
                  <strong>{v.cliente_nombre || 'Cliente Mostrador'}</strong> · {v.metodo_pago}
                </span>
                <span style={{ textAlign: 'right' }}>
                  <strong>${Number(v.total_usd).toFixed(2)}</strong> / Bs. {Number(v.total_bs).toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}