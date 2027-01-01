// Visitas con Vercel Analytics, solo en la web publicada. El código de la partida no se manda.
if (location.protocol === 'https:') {
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va('beforeSend', (evento) => {
    const url = new URL(evento.url);
    url.searchParams.delete('sala');
    url.searchParams.delete('impostor');
    url.searchParams.delete('nunca');
    return { ...evento, url: url.toString() };
  });
  const medicion = document.createElement('script');
  medicion.src = '/_vercel/insights/script.js';
  medicion.defer = true;
  document.head.append(medicion);
}
