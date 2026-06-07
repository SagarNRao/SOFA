import './globals.css';

export const metadata = {
  title: 'EyeFormer — Scanpath Prediction',
  description: 'Predict human visual scanpaths with a Transformer-based gaze model. Upload any image to see where people look.',
  openGraph: {
    title: 'EyeFormer — Scanpath Prediction',
    description: 'Predict human visual scanpaths with a Transformer-based gaze model.',
    type: 'website',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
