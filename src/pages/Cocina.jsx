import { Layout } from '../components/Layout';

export function Cocina() {
  return (
    <Layout titulo="Tablero de Cocina">
      <section className="tarjeta">
        <h2>Comandas de Cocina (Platos)</h2>
        <p className="texto-suave">
          El tablero en tiempo real (Pendiente → En preparación → Listo para despacho) con
          cronómetro en vivo se implementará en la Fase 2.
        </p>
      </section>
    </Layout>
  );
}
