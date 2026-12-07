# Predicting planted seedling survival after the Rim Fire with AlphaEarth

Project page for the AGU26 poster **GC23I-0795**: *Predicting planted seedling survival after the Rim Fire with Google's AlphaEarth Foundations embeddings*, by Philippe Roberge and Robert B. Jackson (Stanford University).

Live page: https://philroberge.github.io/AlphaEarth-Seedling-Survival/

## What's on the page

- **Survival explorer.** Predicted year-3 survival of planted seedlings for sugar pine, Douglas-fir, ponderosa pine and incense cedar on a 200 m grid. Drag the divider to compare with the AlphaEarth embedding field (principal components 1–3 as red, green and blue). Point at any square to see all four species.
- **How AlphaEarth sees the Rim Fire.** From one place on Earth to 64 numbers per 10 m pixel. Steps 3–4 are adapted from Brown and colleagues (2025), Google DeepMind, arXiv:2507.22291, Figure 1D–E.
- **Results.** Held-out AUC: 0.678 with AlphaEarth embeddings, 0.580 with terrain. Also per-species skill, input importance, robustness across exam subsets, and a comparison with TESSERA.
- **The AGU poster.** Times, place and a PDF download.

## Structure

```
index.html                 the page
assets/css/style.css       styles
assets/js/site-config.js   settings (parent origin for the Squarespace embed)
assets/js/main.js          explorer, planting-site map, embed messaging, reveals
assets/img/                maps (webp), figures, team photos
data/grid.json             compact 200 m grid used by the hover read-out (0–100, 255 = outside applicability)
data/sites.json            planting sites with seedling counts by species
data/predictions_200m.csv  full prediction grid (UTM zone 10N)
data/planting_units.csv    planting-site seedling counts
poster/                    poster PDF
embed/squarespace-embed.html  snippet for philroberge.com
scripts/build_site_assets.py  regenerates the maps and data from the model outputs
```

## Hosting

GitHub Pages serves the `main` branch from the root folder (`.nojekyll` is included).

## Adding it to Squarespace

1. Make a blank page and add a full-width section.
2. Add a **Code** block and paste `embed/squarespace-embed.html`.
3. The page reports its height to Squarespace so the iframe grows to fit, and in-page links scroll the parent page.

## Local preview

The page loads JSON with `fetch`, so serve it over http:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Credits

The AlphaEarth Foundations Satellite Embedding dataset is produced by Google and Google DeepMind ([Earth Engine catalog](https://developers.google.com/earth-engine/datasets/catalog/GOOGLE_SATELLITE_EMBEDDING_V1_ANNUAL)). Field records: USDA Forest Service Activity Tracking System, Groveland Ranger District. Hillshade: USGS 3D Elevation Program. This project is independent of Google.
