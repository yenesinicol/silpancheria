import { Layout } from '../components/Layout';

export function Barra() {
  return (
    <Layout titulo="Tablero de Barra">
      <section className="tarjeta">
        <h2>Comandas de Barra (Bebidas)</h2>
        <p className="texto-suave">
          El tablero en tiempo real (Pendiente → En preparación → Listo para despacho) con
          cronómetro en vivo se implementará en la Fase 2.
        </p>
      </section>
    </Layout>
  );
}
