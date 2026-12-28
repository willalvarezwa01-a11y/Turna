import { ArrowLeft, Download, Film, Image as ImageIcon } from 'lucide-react';

interface PromoKitViewProps {
  onBackToHub: () => void;
}

const PROMO_IMAGES = [
  {
    id: 'banner-logo-16-9',
    title: 'Banner oficial con logo Turna (16:9)',
    usage: 'Banner promocional con el logotipo de Turna y frase en español para portada, anuncios o Facebook.',
    src: '/src/assets/images/turna_banner_logo_1798481520052.jpg',
    filename: 'turna-banner-oficial-16x9.jpg',
    aspectClass: 'aspect-video',
  },
  {
    id: 'logo-oficial-1-1',
    title: 'Logotipo oficial de Turna (1:1)',
    usage: 'Ícono oficial de Turna listo para foto de perfil, WhatsApp Business, redes o presentaciones.',
    src: '/src/assets/images/turna_logo_oficial_1798481519556.jpg',
    filename: 'turna-logo-oficial-1x1.jpg',
    aspectClass: 'aspect-square max-h-[380px] mx-auto',
  },
  {
    id: 'hero-16-9',
    title: 'Portada panorámica (16:9)',
    usage: 'Ideal para encabezados web, presentaciones o anuncios de Facebook.',
    src: '/src/assets/images/turna_promo_hero_1798478585438.jpg',
    filename: 'turna-portada-16x9.jpg',
    aspectClass: 'aspect-video',
  },
  {
    id: 'portal-4-3',
    title: 'Portal web + celular (4:3)',
    usage: 'Muestra cómo se ve tu negocio en computadora y teléfono al mismo tiempo.',
    src: '/src/assets/images/turna_promo_portal_1798478587408.jpg',
    filename: 'turna-portal-4x3.jpg',
    aspectClass: 'aspect-[4/3]',
  },
  {
    id: 'social-1-1',
    title: 'Publicación cuadrada (1:1)',
    usage: 'Perfecta para feed de Instagram, Facebook o catálogo de WhatsApp.',
    src: '/src/assets/images/turna_promo_social_1798478587132.jpg',
    filename: 'turna-post-cuadrado-1x1.jpg',
    aspectClass: 'aspect-square',
  },
  {
    id: 'story-9-16',
    title: 'Historia vertical (9:16)',
    usage: 'Lista para Historias de Instagram, Reels o Estados de WhatsApp.',
    src: '/src/assets/images/turna_promo_story_1798478588759.jpg',
    filename: 'turna-historia-9x16.jpg',
    aspectClass: 'aspect-[9/16] max-h-[420px] mx-auto',
  },
];

const PROMO_VIDEO_SRC = '/src/assets/videos/turna_video_explicativo.webm';

export function PromoKitView({ onBackToHub }: PromoKitViewProps) {
  return (
    <div className="min-h-screen bg-[#f6f6f3] text-[#141619]">
      <header className="sticky top-0 z-30 border-b border-[#e3e3de] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToHub}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3e3de] bg-white px-3 py-1.5 text-xs font-medium text-[#141619] hover:border-[#b9b9b2] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a Turna
            </button>
            <h1 className="font-display text-lg font-bold tracking-tight text-[#141619]">
              Material promocional
            </h1>
          </div>

          <a
            href={PROMO_VIDEO_SRC}
            download="turna-video-explicativo.webm"
            className="inline-flex items-center gap-2 rounded-lg bg-[#181a1d] px-4 py-2 text-xs font-medium text-white hover:bg-[#2c3036]"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar video
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10 space-y-12">
        {/* Video Explicativo */}
        <section className="card-flat overflow-hidden p-6 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e3de] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#181a1d] text-white">
                <Film className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-[#141619]">
                  Video explicativo de Turna
                </h2>
                <p className="text-xs text-[#5c6066]">
                  Recorrido real: reserva web del cliente, notificación en vivo en APK/panel, aprobación y WhatsApp manual.
                </p>
              </div>
            </div>
            <a
              href={PROMO_VIDEO_SRC}
              download="turna-video-explicativo.webm"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e3e3de] bg-white px-3.5 py-2 text-xs font-medium text-[#141619] hover:border-[#b9b9b2]"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar .webm
            </a>
          </div>

          <div className="mt-6 overflow-hidden rounded-xl border border-[#e3e3de] bg-[#141619]">
            <video
              src={PROMO_VIDEO_SRC}
              controls
              playsInline
              preload="metadata"
              className="w-full max-h-[540px]"
            >
              Tu navegador no soporta reproducción de video WebM.
            </video>
          </div>
        </section>

        {/* Imágenes Promocionales */}
        <section className="space-y-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e3e3de] bg-white text-[#141619]">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[#141619]">
                Imágenes promocionales
              </h2>
              <p className="text-xs text-[#5c6066]">
                Haz clic en descargar debajo de cada pieza para guardarla en alta calidad.
              </p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {PROMO_IMAGES.map((img) => (
              <article key={img.id} className="card-flat flex flex-col justify-between p-5">
                <div className="overflow-hidden rounded-lg border border-[#e3e3de] bg-[#efefea]">
                  <img
                    src={img.src}
                    alt={img.title}
                    referrerPolicy="no-referrer"
                    className={`w-full object-cover ${img.aspectClass}`}
                  />
                </div>
                <div className="mt-4 flex items-end justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#141619]">{img.title}</h3>
                    <p className="mt-0.5 text-xs text-[#5c6066]">{img.usage}</p>
                  </div>
                  <a
                    href={img.src}
                    download={img.filename}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#181a1d] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2c3036]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
