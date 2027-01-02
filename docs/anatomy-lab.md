# Anatomy Lab

The lab is part of Student Plus, like 3D teeth. `netlify/lab/` holds the pins, notes and plates. `/api/lab` sends them
only after checking the plan, so nothing from that folder may be copied into `public/`. `public/plus.js` asks for them
and shows the locked page; `public/anatomy.js` holds the scoring and the page. The content is never stored on the
device, so the lab needs a connection to open. Practice progress is kept in `sessionStorage`, per account, and is gone
when the tab closes.

## Plates

All images are scans from Sobotta J, McMurrich JP, *Atlas and Text-book of Human Anatomy* (Philadelphia: Saunders),
which the Internet Archive lists as not in copyright. Bones and muscles are from vol. 1 (1914,
`atlastextbookofh01sobouoft`); arteries and veins are from vol. 3 (1907, reprinted 1914, `atlasandtextboo02thomgoog`).

| File | Source | Pins checked against | Changes |
| --- | --- | --- | --- |
| `skull-inferior.webp` | Fig. 41 | Fig. 42, the same drawing with labels | Cropped, greyscale, paper whitened |
| `skull-superior.webp` | Fig. 44 | Fig. 43, same | Same |
| `skull-front.webp`, `orbit.webp` | Fig. 37 | Fig. 38, same | Same |
| `mandible-lateral.webp` | Fig. 91 | Its own printed pointers | As above, captions and pointer lines removed |
| `mandible-medial.webp` | Fig. 93 | Its own printed pointers | As above, captions and pointer lines removed |
| `muscle-outer.webp` | Vol. 1, Fig. 262 | Its own printed captions and pointers | Cropped, paper whitened, captions and pointer lines removed |
| `muscle-middle.webp` | Vol. 1, Fig. 264 | Its own printed captions and pointers | Cropped, paper whitened, captions and pointer lines removed |
| `muscle-deep.webp` | Vol. 1, Fig. 266 | Its own printed captions and pointers | Cropped, paper whitened, captions and pointer lines removed |
| `muscle-inner.webp` | Vol. 1, Fig. 265 | Its own printed captions and pointers | Cropped, paper whitened, captions and pointer lines removed |
| `muscle-face.webp` | Vol. 1, Fig. 260 | Its own printed captions and pointers | Cropped, paper whitened, captions and pointer lines removed |
| `muscle-neck.webp` | Vol. 1, Fig. 256 | Its own printed captions and pointers | Cropped, paper whitened, captions and pointer lines removed |
| `artery-deep.webp` | Vol. 3, Fig. 543 | Its own printed captions and pointers | Cropped, paper whitened, captions and pointer lines removed |
| `artery-neck.webp` | Vol. 3, Fig. 539 | Its own printed captions and pointers | Cropped, paper whitened, captions and pointer lines removed |
| `vein-deep.webp` | Vol. 3, Fig. 592 | Its own printed captions and pointers | Cropped, paper whitened, captions and pointer lines removed |
| `vein-neck.webp` | Vol. 3, Fig. 593 | Its own printed captions and pointers | Cropped, paper whitened, captions and pointer lines removed |
| `vessels-surface.webp` | Vol. 3, Fig. 542 | Fig. 541, the same dissection with labels | Cropped, paper whitened |

Gray's *Anatomy of the Human Body* (1918), Figs. 176, 177, 187, 190 and 193, was the second check for the bones only.
The colour plates were retouched where lettering sat on the drawing, so small smooth patches there are not anatomy.
`vessels-surface.webp` is used twice: once for arteries and once for veins.

## Left out or limited on purpose

- **Mandibular canal:** it is inside the bone, so it has its own view with a dashed line labelled as a schematic.
- **Superior orbital fissure:** hidden from above on this plate, so it is pinned in the orbit and front views.
- **Optic canal:** not clear from the front, so it is pinned only from above.
- **Hypoglossal canal:** pinned only from below, where the plate shows a rod through it.
- **Jugular foramen:** pinned only from above. From below the plate shows the jugular fossa, and the pin says so.

- **Internal carotid in the deep face:** Fig. 543 does not caption it. It was identified from Fig. 592, which shows the
  same dissection with that vessel named.
- **Older names:** the plates say external maxillary, internal maxillary, anterior and posterior facial, caninus,
  triangularis and quadratus. Pins use facial, maxillary, facial and retromandibular, and the current muscle names.
- **Lingual and middle meningeal arteries, cavernous sinus, lingual vein:** not pinned, because these plates do not show
  them clearly.

## Changing it

Pin positions are pixels on the plate. Check any change against the labelled figure, not memory. The tests check that
pins are unique, inside the drawing and on the right landmarks relative to each other. They cannot check anatomy.
New plates go in `netlify/lab/plates/`.
