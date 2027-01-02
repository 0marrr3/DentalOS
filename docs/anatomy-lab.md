# Anatomy Lab

`public/anatomy.js` holds the plates, pins, notes, scoring and page. It needs no server, account data or plan check:
any signed-in student can use it, like notes and 3D teeth. Practice progress is kept in `sessionStorage`, per
account, and is gone when the tab closes.

## Plates

All six images are scans from Sobotta J, McMurrich JP, *Atlas and Text-book of Human Anatomy*, vol. 1 (Philadelphia:
Saunders, 1914), which the Internet Archive lists as not in copyright: `atlastextbookofh01sobouoft`.

| File | Source | Pins checked against | Changes |
| --- | --- | --- | --- |
| `skull-inferior.webp` | Fig. 41 | Fig. 42, the same drawing with labels | Cropped, greyscale, paper whitened |
| `skull-superior.webp` | Fig. 44 | Fig. 43, same | Same |
| `skull-front.webp`, `orbit.webp` | Fig. 37 | Fig. 38, same | Same |
| `mandible-lateral.webp` | Fig. 91 | Its own printed pointers | As above, captions and pointer lines removed |
| `mandible-medial.webp` | Fig. 93 | Its own printed pointers | As above, captions and pointer lines removed |

Gray's *Anatomy of the Human Body* (1918), Figs. 176, 177, 187, 190 and 193, was the second check.

## Left out or limited on purpose

- **Mandibular canal:** it is inside the bone, so it has its own view with a dashed line labelled as a schematic.
- **Superior orbital fissure:** hidden from above on this plate, so it is pinned in the orbit and front views.
- **Optic canal:** not clear from the front, so it is pinned only from above.
- **Hypoglossal canal:** pinned only from below, where the plate shows a rod through it.
- **Jugular foramen:** pinned only from above. From below the plate shows the jugular fossa, and the pin says so.

## Changing it

Pin positions are pixels on the plate. Check any change against the labelled figure, not memory. The tests check that
pins are unique, inside the drawing and on the right landmarks relative to each other. They cannot check anatomy.
New plates also go in `PLATES` in `public/sw.js`.
