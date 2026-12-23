# IT Vector Editor

Owner: নিশু (Jorina)
Status: Spec being collected (2026-12-23); sample EPS files received (Thanksgiving typography bundle 5726×2885, Christmas bundle 5907×3595; both Adobe Illustrator 27 EPS, %%For: Nishat Jahan). Names/text inside samples are just examples — they change per design.

## Vision
- Online-based software first.
- One of many tools she plans to build; later a single website will bring all the tools together.
- Illustrator-type + Flow-type combination overall.

## This tool's job
Batch image-to-vector EPS converter:
1. User uploads many JPG images at once (typically 10 or 20), repeatedly across changing niches/designs; workflow must be reusable per batch.
2. Images are silhouette-type or colorful, on a white background.
3. Remove the white background.
4. Vectorize each image (background-free vector).
5. Expand everything — no live strokes; strokes expanded/outlined like Illustrator Expand.
6. Artboard/size: offer both 6000×4000 and 6000×3000 as selectable formats (owner confirmed these target sizes, not the sample files' sizes).
7. Output: an EPS file for each image.
8. File name: user supplies a name (e.g. taken from ChatGPT or elsewhere); that name is applied to / embedded in the EPS file. Exact naming mechanism to confirm from sample EPS.
9. EPS internal format/structure must match sample EPS files she will provide.

## Open questions
- Sample EPS files: artboard units, layers, grouping, naming inside file, EPS version/compatibility.
- One EPS per image vs one combined EPS? (She said one EPS per image; confirm.)
- Color handling for colorful images: max colors, gradients?
- JPG→PNG step she mentioned before vectorizing: is transparent PNG also a desired output?

## Test batch received 2026-12-23 (10 images)
- 3× black line-art taco typography JPG 1024×1024
- 2× colorful "I'm Not Drunk I'm Patriotic" JPG
- 4× colorful nachos illustration PNG (light grey/white bg)
- 1× black typography "Keep the Lights Burning" PNG
Paths under workspace/user/media_library/image/ (a-black-line-art-*, a-vibrant-*, a-whimsical-doodle-*, f3/f30891df*.png)
- Delivery: shareable link first (Muse space "it-vector-editor" building); later full website containing the tool, hosted via GitHub (GitHub Pages), so keep it static/client-side and exportable.
- Clarified: she wants a repo-ready package/file she can drop into a GitHub repository so it attaches to her website as the software (static index.html / zip), not only a Muse link.
- Idea source: she took concept from ChatGPT; first software = "Bulk Image to EPS Converter" (the tool being built inside IT Vector Editor).
- Structure: IT Vector Editor is the software; Bulk Image to EPS Converter is its first section/tool inside it.
- Image Trace panel like Illustrator (screenshot shared): preset, tracing result view, mode Black and White / Color, threshold slider, advanced, paths/anchors/colors stats, preview, Expand.
- Second part idea pending explanation; she shared an animal silhouette sheet (many black silhouettes on white in one image, workspace/user/media_library/image/78/78a4f3aa*.png).
- Second section: "Bulk Silhouette to EPS Bundle".

## Bulk Silhouette to EPS Bundle requirements (owner-supplied)
1. Upload up to 10 images simultaneously.
2. Automatically detect and remove pure white backgrounds.
3. Preserve original black silhouette shapes.
4. Convert each silhouette into clean vector paths.
5. Export each as genuine EPS with transparent background.
6. Package all EPS into one ZIP bundle.
7. Image previews and processing status.
8. Download individual EPS or complete ZIP.
9. Adjustable vector tracing settings.
10. Clean, professional, responsive interface.
Independent web app, open-source libraries only; no proprietary Illustrator code/assets.
- Silhouette flow: 10 black silhouettes → white background removal → vector trace → ONE combined EPS file (bundle), plus individual/ZIP options.

## Silhouette bundle workflow (owner-supplied)
1. Upload 10 black silhouettes together.
2. Auto white background removal.
3. Vector trace each to vector paths.
4. Drag & drop arrangement on artboard, resize & spacing.
5. Individual grouping: each silhouette a separate editable group.
6. EPS preview before export.
7. Export all silhouettes as one EPS file.
