import { NextResponse } from 'next/server';

const HF_SPACE_BASE = 'https://sagarnrao-dson.hf.space';

/**
 * Uploads an image file to the HF Gradio Space.
 * Returns the temporary file path used by the space.
 */
async function uploadImageToSpace(file) {
  const uploadForm = new FormData();
  uploadForm.append('files', file, file.name || 'image.png');

  const res = await fetch(`${HF_SPACE_BASE}/upload`, {
    method: 'POST',
    body: uploadForm,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upload failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const json = await res.json();
  // Gradio returns an array of file paths
  return json[0];
}

/**
 * Calls the /run/predict endpoint of the Gradio space.
 */
async function runPrediction(filePath, minFix, maxFix, mode) {
  const res = await fetch(`${HF_SPACE_BASE}/run/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      data: [
        { path: filePath }, // Gradio file component
        minFix,
        maxFix,
        mode,
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Prediction failed (${res.status}): ${text.slice(0, 300)}`);
  }

  return res.json();
}

export async function POST(request) {
  try {
    const formData = await request.formData();

    const imageFile = formData.get('image');
    if (!imageFile || typeof imageFile === 'string') {
      return NextResponse.json({ error: 'No image provided.' }, { status: 400 });
    }

    const minFix = parseFloat(formData.get('min_fix') ?? '10');
    const maxFix = parseFloat(formData.get('max_fix') ?? '25');
    const mode = formData.get('mode') ?? 'Variable length (EOS-based)';

    // Step 1 — Upload the image
    const filePath = await uploadImageToSpace(imageFile);

    // Step 2 — Run prediction
    const result = await runPrediction(filePath, minFix, maxFix, mode);

    // result.data = [plotDict, markdownStr]
    const [plotData, statsMarkdown] = result.data ?? [];

    return NextResponse.json({
      plot: plotData,       // { type: 'plotly', plot: '...' }
      stats: statsMarkdown, // markdown string with fixation stats
    });
  } catch (err) {
    console.error('[predict route]', err);
    return NextResponse.json(
      { error: err.message ?? 'An unexpected error occurred.' },
      { status: 500 },
    );
  }
}

// Route Segment Config (App Router syntax)
// Gives the function up to 60 s on Vercel Pro; 10 s on Hobby (upgrade if needed)
export const maxDuration = 60;
export const dynamic = 'force-dynamic';
