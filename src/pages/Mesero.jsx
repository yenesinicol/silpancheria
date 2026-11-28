import { Layout } from '../components/Layout';

export function Mesero() {
  return (
    <Layout titulo="Mesero / Caja">
      <section className="tarjeta">
        <h2>Toma de pedidos</h2>
        <p className="texto-suave">
          El módulo completo de toma de pedidos (mesa / para llevar), validación de stock
          con <code>writeBatch</code> y seguimiento de despacho se implementará en la Fase 2.
        </p>
      </section>
    </Layout>
  );
}
