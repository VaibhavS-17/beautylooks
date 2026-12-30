import { ImageResponse } from 'next/og';

export const alt = 'Beauty Looks Mumbai — Genuine Skincare, Facial Kits & Cosmetics';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #0C0A09 0%, #1C1917 55%, #2D2216 100%)',
          padding: '64px 72px',
          color: '#FFFFFF',
          fontFamily: 'serif',
          position: 'relative',
          border: '10px solid #C9A94E',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '9999px',
              border: '2px solid #C9A94E',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#C9A94E',
              fontSize: '22px',
              fontWeight: 700,
              fontFamily: 'sans-serif',
              background: '#1C1917',
            }}
          >
            BL
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: '18px',
              letterSpacing: '0.28em',
              textTransform: 'uppercase',
              color: '#C9A94E',
              fontFamily: 'sans-serif',
              fontWeight: 700,
            }}
          >
            Simple • Genuine • Affordable
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div
            style={{
              fontSize: '76px',
              fontWeight: 700,
              lineHeight: 1.05,
              color: '#FFFFFF',
              letterSpacing: '-0.02em',
            }}
          >
            Beauty Looks Mumbai
          </div>
          <div
            style={{
              fontSize: '30px',
              fontWeight: 400,
              lineHeight: 1.35,
              color: '#E7E2D8',
              fontFamily: 'sans-serif',
              maxWidth: '900px',
            }}
          >
            100% Authentic Salon-Grade Facial Kits, Serums, Face Masks &amp; Cosmetics
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid rgba(201,169,78,0.4)',
            paddingTop: '28px',
            fontFamily: 'sans-serif',
            fontSize: '22px',
            color: '#D6CEBE',
          }}
        >
          <div style={{ display: 'flex', gap: '28px' }}>
            <span>Free Delivery Above ₹499</span>
            <span>•</span>
            <span>Mumbai &amp; Pan-India Shipping</span>
          </div>
          <span style={{ color: '#C9A94E', fontWeight: 700 }}>beautylooksmumbai.com</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
