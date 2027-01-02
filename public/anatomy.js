// Anatomy Lab: name numbered structures on real anatomical plates. Free to every signed-in student, like
// notes and 3D teeth. Nothing is sent or saved online; progress stays in this browser tab.
// Each pin is [name, x, y, note, other accepted answers, side?] in pixels of its plate. Positions were checked
// against the labelled versions of the same plates (see SOURCES), so move a pin only with the source open.
window.Anatomy = (() => {
  const $ = id => document.getElementById(id)
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

  // ---------- content ----------
  const SOBOTTA = 'Sobotta & McMurrich 1914', CLEANED = 'printed captions and pointer lines removed'
  const TOPICS = [
    {
      id: 'skull', name: 'Skull & cranial base', about: 'The foramina, fissures and canals, and what passes through each.', thumb: '50% 46%',
      views: [
        {
          id: 'inferior', name: 'From below', img: 'skull-inferior', w: 1300, h: 1771, alt: 'Base of the skull seen from below, teeth at the top', source: `${SOBOTTA}, Fig. 41; labels checked against Fig. 42`,
          hint: 'The front of the skull is at the top. A thin rod has been passed through one canal to show its course.',
          pins: [
            ['Incisive foramen', 641, 128, 'Opens behind the upper central incisors. Carries the nasopalatine nerves and branches of the sphenopalatine and greater palatine vessels.', ['incisive fossa', 'incisive canal'], 'r'],
            ['Zygomatic arch', 1197, 526, 'The temporal process of the zygomatic bone joined to the zygomatic process of the temporal bone. The masseter arises from it.', ['zygoma']],
            ['Mandibular fossa', 1112, 778, 'The hollow in the temporal bone that receives the head of the mandible at the temporomandibular joint.', ['glenoid fossa']],
            ['Foramen ovale', 888, 765, 'Carries the mandibular nerve (V3) out of the skull, with the accessory meningeal artery and usually the lesser petrosal nerve.', ['oval foramen']],
            ['Foramen spinosum', 348, 784, 'Just behind and lateral to the foramen ovale. Carries the middle meningeal artery and the meningeal branch of V3.', []],
            ['Foramen lacerum', 524, 806, 'Filled by cartilage in life. The internal carotid artery passes across its upper part rather than down through it.', []],
            ['Carotid canal', 369, 874, 'The round opening in front of the jugular fossa. The internal carotid artery and its sympathetic plexus enter here.', ['external opening of carotid canal', 'carotid foramen']],
            ['Jugular fossa', 334, 938, 'Holds the superior bulb of the internal jugular vein. The jugular foramen opens from its depth; see it clearly in the view from above.', []],
            ['Hypoglossal canal', 871, 917, 'Above the occipital condyle. The rod shows its course. Carries the hypoglossal nerve (XII).', ['anterior condylar canal']],
            ['Styloid process', 1039, 915, 'A slender spike of temporal bone. Stylohyoid, styloglossus and stylopharyngeus arise from it.', []],
            ['Stylomastoid foramen', 249, 961, 'Between the styloid and mastoid processes. The facial nerve (VII) leaves the skull here.', []],
            ['Mastoid process', 1181, 1012, 'The bony lump behind the ear. Sternocleidomastoid attaches to it.', ['mastoid']],
            ['Occipital condyle', 476, 998, 'Rests on the atlas (C1) and allows nodding.', ['condyle of occipital bone']],
            ['Foramen magnum', 655, 1112, 'The brainstem meets the spinal cord here. Also carries the vertebral arteries and the spinal roots of the accessory nerve (XI).', []]
          ]
        },
        {
          id: 'superior', name: 'From above', img: 'skull-superior', w: 1300, h: 1587, alt: 'Floor of the cranial cavity seen from above, front of the skull at the top', source: `${SOBOTTA}, Fig. 44; labels checked against Fig. 43`,
          hint: 'The skull cap has been removed. The front of the skull is at the top.',
          aside: 'The superior orbital fissure is hidden under the lesser wing here, so it is in the orbit view.',
          pins: [
            ['Cribriform plate', 611, 339, 'Part of the ethmoid. The olfactory nerve fibres (I) pass through its small holes.', ['cribriform plate of ethmoid']],
            ['Optic canal', 546, 593, 'Passes through the root of the lesser wing of the sphenoid. Carries the optic nerve (II) and the ophthalmic artery.', ['optic foramen']],
            ['Foramen rotundum', 452, 671, 'In the greater wing of the sphenoid. Carries the maxillary nerve (V2) to the pterygopalatine fossa.', ['round foramen']],
            ['Foramen ovale', 868, 766, 'The largest oval opening in the greater wing. Carries the mandibular nerve (V3).', ['oval foramen']],
            ['Foramen spinosum', 924, 823, 'The small hole behind and lateral to the foramen ovale. Carries the middle meningeal artery.', []],
            ['Foramen lacerum', 835, 809, 'At the tip of the petrous temporal bone. Closed by cartilage in life; the internal carotid artery passes across its upper part.', []],
            ['Sella turcica', 641, 675, 'The saddle on the body of the sphenoid. Its hollow, the hypophyseal fossa, holds the pituitary gland.', ['hypophyseal fossa', 'pituitary fossa', 'sella'], 'r'],
            ['Internal acoustic meatus', 421, 939, 'On the back of the petrous temporal bone. Carries the facial (VII) and vestibulocochlear (VIII) nerves and the labyrinthine artery.', ['internal auditory meatus', 'internal acoustic canal', 'internal auditory canal', 'iam']],
            ['Jugular foramen', 887, 1006, 'Between the petrous temporal and occipital bones. Carries nerves IX, X and XI, and the sigmoid sinus leaves here as the internal jugular vein.', []],
            ['Foramen magnum', 629, 1154, 'The brainstem meets the spinal cord here. Also carries the vertebral arteries and the spinal roots of the accessory nerve (XI).', [], 'l']
          ]
        },
        {
          id: 'orbit', name: 'Orbit', img: 'orbit', w: 1300, h: 560, alt: 'Both orbits seen from the front', source: `${SOBOTTA}, detail of Fig. 37; labels checked against Fig. 38`,
          hint: 'The skull faces you, so its right side is on your left.',
          aside: 'The optic canal lies deep to the inner end of the superior orbital fissure. It is not clear in this drawing, so it is pinned only in the view from above.',
          pins: [
            ['Superior orbital fissure', 437,195, 'Between the lesser and greater wings of the sphenoid. Carries nerves III, IV and VI, the branches of V1 and the superior ophthalmic vein.', ['sphenoidal fissure', 'sof']],
            ['Inferior orbital fissure', 325,402, 'Between the greater wing and the maxilla. Carries the zygomatic nerve, infraorbital vessels and, along its edge, the infraorbital nerve.', ['iof', 'sphenomaxillary fissure']],
            ['Greater wing of sphenoid', 1030,290, 'Forms the back part of the lateral wall of the orbit.', ['greater wing', 'greater wing of the sphenoid', 'sphenoid', 'sphenoid bone']],
            ['Frontal bone (orbital plate)', 960,95, 'Forms most of the roof of the orbit.', ['frontal bone', 'orbital plate of frontal bone', 'orbital plate']],
            ['Zygomatic bone', 90,300, 'Forms the cheek, and the front of the lateral wall of the orbit.', ['zygoma', 'malar bone', 'cheek bone', 'cheekbone']],
            ['Lacrimal bone', 814,232, 'A thin bone on the medial wall. With the maxilla it forms the fossa for the lacrimal sac.', ['lachrymal bone', 'lacrimal']]
          ]
        }
      ]
    },
    {
      id: 'mandible', name: 'Mandible', about: 'Outer and inner surfaces, and the path of the inferior alveolar nerve.', thumb: '50% 50%',
      views: [
        {
          id: 'lateral', name: 'Lateral', img: 'mandible-lateral', w: 1300, h: 1009, alt: 'Mandible seen from its outer side', source: `${SOBOTTA}, Fig. 91; printed captions and pointer lines removed`,
          hint: 'The far side of the jaw shows behind. Every pin is on the near side.',
          pins: [
            ['Coronoid process', 838, 218, 'The temporalis muscle inserts here.', ['coronoid'], 'l'],
            ['Mandibular notch', 996, 368, 'The dip between the coronoid and condylar processes. The masseteric nerve and vessels cross it.', ['sigmoid notch', 'coronoid notch of mandible', 'notch of mandible']],
            ['Head of mandible (condyle)', 1189, 278, 'The rounded top of the condylar process. It meets the articular disc of the temporomandibular joint.', ['head of mandible', 'head of the mandible', 'condyle', 'condylar head', 'mandibular condyle', 'condylar process', 'head of condylar process', 'mandibular head']],
            ['Neck of mandible', 1155, 376, 'The narrow part below the head. Part of the lateral pterygoid inserts on its front.', ['neck', 'neck of the mandible', 'condylar neck', 'neck of condyle', 'neck of condylar process']],
            ['Ramus', 966, 573, 'The upright part of the mandible. The masseter covers and inserts on its outer surface.', ['ramus of mandible', 'mandibular ramus', 'ramus of the mandible']],
            ['Angle', 941, 888, 'Where the lower border meets the back of the ramus. The masseter attaches outside and medial pterygoid inside.', ['angle of mandible', 'mandibular angle', 'angle of the mandible', 'gonial angle', 'gonion']],
            ['Oblique line', 748, 558, 'Runs down and forward from the front edge of the ramus.', ['external oblique line', 'external oblique ridge', 'oblique ridge'], 'l'],
            ['Alveolar process', 402, 671, 'The part of the body that holds the tooth sockets. It is lost gradually after teeth are removed.', ['alveolar part', 'alveolar bone', 'alveolar ridge', 'alveolar border', 'alveolar part of mandible']],
            ['Mental foramen', 252, 778, 'Usually below the second premolar or between the premolars. The mental nerve and vessels leave the bone here.', []],
            ['Body', 505, 847, 'The horizontal part of the mandible that carries the teeth.', ['body of mandible', 'mandibular body', 'body of the mandible']],
            ['Mental protuberance', 53, 855, 'The bony point of the chin, in the midline.', ['chin', 'mental eminence']]
          ]
        },
        {
          id: 'medial', name: 'Medial', img: 'mandible-medial', w: 1400, h: 905, alt: 'Half of the mandible seen from its inner side, cut through the midline', source: `${SOBOTTA}, Fig. 93; printed captions and pointer lines removed`,
          hint: 'The jaw is cut at the midline, on the left of the picture. You are looking at its tongue side.',
          pins: [
            ['Coronoid process', 935, 80, 'The temporalis muscle inserts on its tip, edges and inner surface.', ['coronoid'], 'l'],
            ['Mandibular notch', 1105, 231, 'The dip between the coronoid and condylar processes.', ['sigmoid notch', 'notch of mandible']],
            ['Condylar process', 1287, 101, 'Made up of the head and neck. The head forms the lower half of the temporomandibular joint.', ['condyle', 'condyloid process', 'condylar head', 'head of mandible', 'mandibular condyle']],
            ['Lingula', 1044, 358, 'A tongue of bone beside the mandibular foramen. The sphenomandibular ligament attaches to it: a landmark for the inferior alveolar nerve block.', ['lingula of mandible', 'lingula of the mandible'], 'l'],
            ['Mandibular foramen', 1084, 377, 'The inferior alveolar nerve and vessels enter the mandibular canal here.', ['inferior dental foramen']],
            ['Mylohyoid groove', 862, 619, 'Runs down and forward from the mandibular foramen. Carries the nerve and vessels to mylohyoid.', []],
            ['Angle', 1088, 742, 'Medial pterygoid inserts on the rough inner surface here.', ['angle of mandible', 'mandibular angle', 'angle of the mandible', 'gonial angle']],
            ['Alveolar process', 394, 532, 'The part of the body that holds the tooth sockets.', ['alveolar part', 'alveolar bone', 'alveolar ridge', 'alveolar border', 'alveolar part of mandible']],
            ['Sublingual fossa', 260, 696, 'A shallow hollow above the front of the mylohyoid line, for the sublingual gland.', ['sublingual depression']],
            ['Genial tubercles', 180, 725, 'Small spikes beside the midline, also called the mental spines. Genioglossus arises from the upper and geniohyoid from the lower.', ['genial tubercle', 'mental spine', 'mental spines', 'superior and inferior mental spines']],
            ['Mylohyoid line', 566, 644, 'The ridge where the mylohyoid muscle arises. It separates the sublingual fossa above from the submandibular fossa below.', ['mylohyoid ridge', 'internal oblique line', 'internal oblique ridge'], 'l'],
            ['Submandibular fossa', 610, 721, 'The hollow below the mylohyoid line, for the submandibular gland.', ['submandibular depression', 'submaxillary fossa'], 'l']
          ]
        },
        {
          id: 'canal', name: 'Nerve path', img: 'mandible-medial', w: 1400, h: 905, alt: 'Half of the mandible seen from its inner side, with a dashed line drawn across it', source: `${SOBOTTA}, Fig. 93, with our own schematic line. Course described in Gray 1918`,
          schematic: 'Schematic: this path runs inside the bone and cannot be seen from the surface. The dashed line shows its usual course, not a measured one. It varies between people, so surgery relies on imaging.',
          hint: 'You are looking at the tongue side. The front end of the dashed line marks a spot on the other, outer surface.',
          line: 'M1084 377C1014 520 931 612 830 664C763 696 637 738 511 738C444 738 394 725 369 700',
          pins: [
            ['Mandibular foramen', 1084, 377, 'The way in. The inferior alveolar nerve and vessels enter here, on the inner side of the ramus.', ['inferior dental foramen']],
            ['Mandibular canal', 704, 713, 'Runs down and forward in the ramus, then forward in the body below the tooth roots. Carries the inferior alveolar nerve and vessels.', ['inferior alveolar canal', 'inferior dental canal', 'inferior alveolar nerve canal', 'mandibular nerve canal'], 'r'],
            ['Mental foramen', 369, 700, 'The way out, on the outer surface near the premolar roots. The mental nerve leaves here; the incisive branch continues forward in the bone.', []]
          ]
        }
      ]
    },
    {
      id: 'face', name: 'Maxilla & facial bones', about: 'The bones of the face and the openings you can find from the front.', thumb: '50% 42%',
      views: [
        {
          id: 'front', name: 'From the front', img: 'skull-front', w: 1200, h: 1807, alt: 'Skull seen from the front', source: `${SOBOTTA}, Fig. 37; labels checked against Fig. 38`,
          hint: 'The skull faces you, so its right side is on your left.',
          pins: [
            ['Frontal bone', 547, 379, 'Forms the forehead and the roof of each orbit.', ['frontal'], 'l'],
            ['Superior orbital fissure', 426, 755, 'Between the wings of the sphenoid. Carries nerves III, IV and VI, the branches of V1 and the superior ophthalmic vein.', ['sphenoidal fissure', 'sof']],
            ['Frontal process of maxilla', 544, 781, 'Rises between the nasal and lacrimal bones to meet the frontal bone.', ['frontal process', 'frontal process of the maxilla'], 'l'],
            ['Inferior orbital fissure', 358, 901, 'Between the greater wing and the maxilla. Carries the zygomatic nerve, infraorbital vessels and, along its edge, the infraorbital nerve.', ['iof']],
            ['Zygomatic bone', 150, 959, 'The cheekbone. It joins the maxilla, frontal, sphenoid and temporal bones.', ['zygoma', 'malar bone', 'cheek bone', 'cheekbone']],
            ['Anterior nasal spine', 599, 1135, 'A point of bone where the two maxillae meet below the nose. Used as a landmark in cephalometrics.', ['ans'], 'l'],
            ['Alveolar process of maxilla', 413, 1270, 'Holds the sockets of the upper teeth.', ['alveolar process', 'alveolar bone', 'alveolar process of the maxilla', 'maxillary alveolar process', 'alveolar ridge']],
            ['Nasal bone', 631, 748, 'The pair of nasal bones forms the bridge of the nose.', ['nasal', 'nasal bones'], 'r'],
            ['Infraorbital foramen', 817, 1034, 'Below the rim of the orbit. The infraorbital nerve, a branch of V2, leaves here to supply the lower eyelid, side of the nose and upper lip.', ['infra orbital foramen']],
            ['Inferior nasal concha', 676, 1053, 'A separate curled bone on the side wall of the nasal cavity.', ['inferior concha', 'inferior turbinate', 'inferior nasal turbinate', 'inferior turbinated bone']],
            ['Maxilla (anterior surface)', 772, 1141, 'The upper jaw. Most of the maxilla is hollowed by the maxillary sinus.', ['maxilla', 'body of maxilla', 'maxillary bone', 'anterior surface of maxilla']],
            ['Mental foramen', 795, 1630, 'On the front of the mandible below the premolars. The mental nerve leaves here.', []]
          ]
        }
      ]
    },
    {
      id: 'muscles', name: 'Muscles of the head & neck', about: 'The four muscles of mastication, the muscles of the face, and the floor of the mouth and neck.', thumb: '50% 50%',
      views: [
        {
          id: 'outer', name: 'Chewing, outer', img: 'muscle-outer', w: 1300, h: 1201, alt: 'Side of the head, facing left, with the skin and the surface muscles of the face removed', source: `${SOBOTTA}, vol. 1, Fig. 262; ${CLEANED}`,
          hint: 'The head faces left. Some surface muscles have been cut, so only their ends show.',
          pins: [
            ['Masseter', 571, 958, 'Runs from the zygomatic arch to the outer side of the ramus and angle. Raises the mandible. Supplied by the masseteric nerve (V3).', ['masseter muscle'], 'r'],
            ['Temporal fascia', 875, 210, 'A strong sheet over the temporalis. It is attached below to the zygomatic arch, and the muscle partly arises from it.', ['temporalis fascia']],
            ['Buccinator', 395, 900, 'The muscle of the cheek. Keeps food between the teeth. Supplied by the facial nerve (VII), so it is not a muscle of mastication.', ['buccinator muscle']],
            ['Parotid gland', 793, 818, 'The largest salivary gland. The facial nerve branches inside it but does not supply it.', ['parotid', 'parotid salivary gland']],
            ['Orbicularis oris', 243, 911, 'Circles the mouth and closes the lips. Supplied by the facial nerve (VII).', []],
            ['Orbicularis oculi', 372, 438, 'Circles the eye and closes the lids. Supplied by the facial nerve (VII).', []],
            ['Levator anguli oris', 349, 724, 'Arises from the canine fossa, below the infraorbital foramen, and raises the corner of the mouth.', ['caninus', 'levator anguli oris muscle']],
            ['Mentalis', 214, 1128, 'Arises from the front of the mandible and lifts the skin of the chin, pushing up the lower lip.', ['mentalis muscle']],
            ['Sternocleidomastoid', 921, 911, 'Runs to the mastoid process from the sternum and clavicle. Turns the face to the opposite side. Supplied by the accessory nerve (XI).', ['scm', 'sternomastoid', 'sternocleidomastoid muscle']],
            ['Frontal belly of occipitofrontalis', 442, 128, 'Raises the eyebrows and wrinkles the forehead. Supplied by the facial nerve (VII).', ['frontalis', 'frontal belly', 'occipitofrontalis frontal belly']],
            ['Occipital belly of occipitofrontalis', 1214, 502, 'Pulls the scalp backwards. Supplied by the posterior auricular branch of the facial nerve (VII).', ['occipitalis', 'occipital belly', 'occipitofrontalis occipital belly']]
          ]
        },
        {
          id: 'middle', name: 'Chewing, middle', img: 'muscle-middle', w: 1300, h: 1295, alt: 'Side of the head, facing left, with the zygomatic arch and the sheet over the temple removed', source: `${SOBOTTA}, vol. 1, Fig. 264; ${CLEANED}`,
          hint: 'The head faces left. The zygomatic arch is gone, and one large muscle has been cut through near the angle of the jaw.',
          pins: [
            ['Temporalis', 772, 308, 'Fans out over the temporal fossa and inserts on the coronoid process. Raises the mandible; its back fibres pull it backwards. Supplied by the deep temporal nerves (V3).', ['temporal muscle', 'temporalis muscle']],
            ['Masseter', 625, 1029, 'Only its lower end is left, on the outer side of the ramus and angle. It normally reaches up to the zygomatic arch.', ['masseter muscle']],
            ['Buccinator', 386, 899, 'Arises from both jaws beside the molars and from the pterygomandibular raphe. An inferior alveolar nerve block needle passes through it.', ['buccinator muscle']],
            ['Corrugator supercilii', 278, 476, 'Draws the eyebrows together, making upright creases above the nose.', ['corrugator', 'corrugator muscle']],
            ['Procerus', 195, 547, 'Lies over the bridge of the nose and pulls down the skin between the eyebrows.', ['procerus nasi']],
            ['Splenius capitis', 1102, 859, 'A muscle of the back of the neck. Extends the head and turns it to the same side.', ['splenius']],
            ['Sternocleidomastoid', 886, 922, 'Attaches to the mastoid process behind the ear. Supplied by the accessory nerve (XI).', ['scm', 'sternomastoid', 'sternocleidomastoid muscle']],
            ['Parotid gland', 761, 842, 'Fills the space behind the ramus, in front of the ear and the sternocleidomastoid.', ['parotid', 'parotid salivary gland']],
            ['Epicranial aponeurosis', 1045, 149, 'The sheet that joins the frontal and occipital bellies of occipitofrontalis across the top of the head.', ['galea aponeurotica', 'galea', 'aponeurosis epicranialis']],
            ['Mentalis', 229, 1194, 'Arises from the front of the mandible and lifts the skin of the chin.', ['mentalis muscle']],
            ['Auricularis posterior', 1102, 668, 'A small muscle behind the ear. Supplied by the facial nerve (VII).', ['posterior auricular muscle', 'posterior auricularis']]
          ]
        },
        {
          id: 'deep', name: 'Chewing, deep', img: 'muscle-deep', w: 1100, h: 1303, alt: 'Side of the face, facing left, with the cheekbone, the coronoid process and the outer chewing muscle removed', source: `${SOBOTTA}, vol. 1, Fig. 266; ${CLEANED}`,
          hint: 'The head faces left with the mouth open. The coronoid process has been removed to show what lies behind it.',
          pins: [
            ['Lateral pterygoid', 804, 643, 'Runs back from the sphenoid to the neck of the mandible and the joint disc. Pulls the condyle forwards, which helps open the mouth. Supplied by V3.', ['external pterygoid', 'pterygoideus lateralis', 'lateral pterygoid muscle']],
            ['Medial pterygoid', 844, 918, 'Runs down and back to the inner side of the angle. Raises the mandible. Supplied by V3.', ['internal pterygoid', 'pterygoideus medialis', 'medial pterygoid muscle']],
            ['Buccinator', 580, 948, 'The muscle of the cheek. It meets the superior constrictor of the pharynx at the pterygomandibular raphe.', ['buccinator muscle']],
            ['Parotid duct', 580, 804, 'Cut short here. It crosses the masseter, pierces the buccinator and opens opposite the upper second molar.', ['stensen duct', 'stensens duct', 'stenson duct', 'duct of parotid gland']],
            ['Temporalis', 814, 175, 'The lower part has been removed with the coronoid process, where it inserts.', ['temporal muscle', 'temporalis muscle']],
            ['TMJ capsule', 1038, 551, 'The loose sleeve around the temporomandibular joint. Part of the lateral pterygoid inserts on it and on the disc.', ['capsule of tmj', 'articular capsule', 'joint capsule', 'capsule of temporomandibular joint', 'temporomandibular joint capsule', 'tmj', 'temporomandibular joint']],
            ['Mentalis', 361, 1218, 'Arises from the front of the mandible and lifts the skin of the chin.', ['mentalis muscle']],
            ['Orbicularis oculi', 520, 310, 'Only the eyelid part is left. It closes the lids gently, as in blinking.', [], 'r'],
            ['Nasalis', 193, 490, 'Lies on the side of the nose. It narrows and widens the nostril.', ['nasalis muscle']],
            ['Procerus', 163, 415, 'Lies over the bridge of the nose and pulls down the skin between the eyebrows.', ['procerus nasi']],
            ['Corrugator supercilii', 356, 277, 'Cut short here. Draws the eyebrows together.', ['corrugator', 'corrugator muscle']]
          ]
        },
        {
          id: 'inner', name: 'Chewing, inner', img: 'muscle-inner', w: 1300, h: 954, alt: 'Inner side of one half of the jaws, front teeth on the left, with the tongue and soft palate removed', source: `${SOBOTTA}, vol. 1, Fig. 265; ${CLEANED}`,
          hint: 'You are looking from the tongue side, with the front teeth on the left. Several muscles are cut close to the bone.',
          pins: [
            ['Medial pterygoid', 861, 548, 'Inserts on the inner side of the ramus and angle, opposite the masseter. The two form a sling around the jaw.', ['internal pterygoid', 'pterygoideus medialis', 'medial pterygoid muscle']],
            ['Lateral pterygoid', 984, 357, 'Seen behind and above the medial pterygoid, running back to the neck of the mandible.', ['external pterygoid', 'pterygoideus lateralis', 'lateral pterygoid muscle']],
            ['Mylohyoid', 479, 705, 'Cut along its origin, the mylohyoid line. With its partner it forms the floor of the mouth. Supplied by the nerve to mylohyoid (V3).', ['mylohyoid muscle']],
            ['Genioglossus', 165, 730, 'Cut at its origin, the upper genial tubercles. Pushes the tongue forwards. Supplied by the hypoglossal nerve (XII).', ['genioglossus muscle']],
            ['Geniohyoid', 131, 777, 'Cut at its origin, the lower genial tubercles. Pulls the hyoid forwards. Supplied by C1 fibres carried with the hypoglossal nerve.', ['geniohyoid muscle']],
            ['Digastric (anterior belly)', 145, 914, 'Attaches to the digastric fossa on the lower border of the mandible. Supplied by the nerve to mylohyoid (V3).', ['anterior belly of digastric', 'anterior digastric', 'digastric']],
            ['Pterygoid hamulus', 727, 423, 'A small hook on the medial pterygoid plate. The tendon of tensor veli palatini turns around it, and the pterygomandibular raphe starts from it.', ['hamulus', 'hamulus of pterygoid process', 'hamular process', 'pterygoid hook'], 'l'],
            ['Stylomandibular ligament', 991, 644, 'Runs from the styloid process to the angle of the mandible.', []],
            ['Styloid process', 1031, 524, 'Stylohyoid, styloglossus and stylopharyngeus arise from it. Their cut ends are close by.', ['styloid']]
          ]
        },
        {
          id: 'face', name: 'Face', img: 'muscle-face', w: 1200, h: 1431, alt: 'Head turned slightly to the left with the skin removed', source: `${SOBOTTA}, vol. 1, Fig. 260; ${CLEANED}`,
          hint: 'The head faces left. Apart from one large neck muscle, every muscle pinned here is supplied by the facial nerve (VII).',
          pins: [
            ['Frontal belly of occipitofrontalis', 491, 138, 'Raises the eyebrows and wrinkles the forehead. It has no attachment to bone.', ['frontalis', 'frontal belly', 'occipitofrontalis frontal belly'], 'l'],
            ['Orbicularis oculi', 554, 470, 'The outer part shuts the eye tightly; the eyelid part closes it gently. In facial palsy the eye may not close.', [], 'l'],
            ['Zygomaticus major', 502, 795, 'From the zygomatic bone to the corner of the mouth. Pulls it up and out, as in smiling.', ['zygomaticus'], 'r'],
            ['Risorius', 578, 905, 'Pulls the corner of the mouth sideways.', ['risorius muscle'], 'r'],
            ['Levator labii superioris', 335, 705, 'From the lower rim of the orbit to the upper lip, which it raises. It covers the infraorbital foramen.', [], 'r'],
            ['Levator labii superioris alaeque nasi', 236, 770, 'Runs beside the nose. Raises the upper lip and widens the nostril.', ['llsan', 'levator labii superioris alaeque nasi muscle'], 'l'],
            ['Zygomaticus minor', 377, 750, 'Runs to the upper lip, in front of the zygomaticus major, and helps raise the lip.', [], 'r'],
            ['Levator anguli oris', 348, 830, 'Lies deep to the muscles that raise the upper lip. Raises the corner of the mouth.', ['caninus', 'levator anguli oris muscle'], 'l'],
            ['Orbicularis oris', 279, 938, 'Circles the mouth. Closes and purses the lips.', [], 'l'],
            ['Depressor labii inferioris', 319, 1081, 'Pulls the lower lip down and slightly outwards.', ['quadratus labii inferioris'], 'l'],
            ['Depressor anguli oris', 434, 1110, 'Pulls the corner of the mouth down.', ['triangularis'], 'l'],
            ['Platysma', 617, 1201, 'A thin sheet in the skin of the neck, reaching up over the lower border of the mandible. Supplied by the cervical branch of VII.', ['platysma muscle'], 'r'],
            ['Nasalis', 171, 630, 'Lies on the side of the nose. It narrows and widens the nostril.', ['nasalis muscle'], 'l'],
            ['Procerus', 154, 561, 'Lies over the bridge of the nose and pulls down the skin between the eyebrows.', ['procerus nasi'], 'l'],
            ['Sternocleidomastoid', 846, 1064, 'The one muscle pinned here that is not supplied by the facial nerve. Its motor supply is the accessory nerve (XI).', ['scm', 'sternomastoid', 'sternocleidomastoid muscle'], 'r'],
            ['Parotid fascia', 765, 904, 'The covering of the parotid gland, continued forwards over the masseter.', ['parotideomasseteric fascia', 'parotid masseteric fascia', 'masseteric fascia', 'parotid capsule'], 'r']
          ]
        },
        {
          id: 'neck', name: 'Neck', img: 'muscle-neck', w: 1100, h: 1483, alt: 'Left side of the neck with the chin raised and the skin removed', source: `${SOBOTTA}, vol. 1, Fig. 256; ${CLEANED}`,
          hint: 'The chin points left and up. The collar bone is at the bottom.',
          pins: [
            ['Sternocleidomastoid', 511, 856, 'Divides the neck into anterior and posterior triangles. Supplied by the accessory nerve (XI).', ['scm', 'sternomastoid', 'sternocleidomastoid muscle'], 'r'],
            ['Digastric (anterior belly)', 258, 420, 'From the mandible to the tendon held at the hyoid. Helps open the mouth. Supplied by the nerve to mylohyoid (V3).', ['anterior belly of digastric', 'anterior digastric']],
            ['Digastric (posterior belly)', 558, 564, 'From the medial side of the mastoid process to the tendon at the hyoid. Supplied by the facial nerve (VII).', ['posterior belly of digastric', 'posterior digastric']],
            ['Stylohyoid', 503, 554, 'From the styloid process to the hyoid. Supplied by the facial nerve (VII).', ['stylohyoid muscle'], 'r'],
            ['Mylohyoid', 270, 541, 'Lies above the anterior belly of digastric and forms the floor of the mouth.', ['mylohyoid muscle']],
            ['Hyoid bone', 270, 606, 'Hangs from muscles and ligaments and joins no other bone. The suprahyoid muscles are above it, the infrahyoid muscles below.', ['hyoid']],
            ['Thyrohyoid', 287, 685, 'From the thyroid cartilage to the hyoid. Supplied by C1 fibres carried with the hypoglossal nerve.', ['thyrohyoid muscle']],
            ['Omohyoid (superior belly)', 212, 850, 'Runs from the intermediate tendon up to the hyoid. Supplied by the ansa cervicalis.', ['superior belly of omohyoid', 'superior omohyoid']],
            ['Omohyoid (inferior belly)', 478, 1211, 'Runs from the scapula to the intermediate tendon, crossing the posterior triangle.', ['inferior belly of omohyoid', 'inferior omohyoid'], 'r'],
            ['Sternohyoid', 153, 999, 'From the sternum and clavicle to the hyoid, which it lowers. Supplied by the ansa cervicalis.', ['sternohyoid muscle']],
            ['Levator scapulae', 616, 907, 'From the upper cervical vertebrae to the scapula, which it raises.', []],
            ['Trapezius', 765, 953, 'Its front edge is the back border of the posterior triangle. Supplied by the accessory nerve (XI).', ['trapezius muscle']],
            ['Scalene muscles', 467, 1068, 'From the cervical vertebrae to the upper two ribs. The brachial plexus and subclavian artery pass between the anterior and middle ones.', ['scalenes', 'scalene', 'scaleni'], 'r'],
            ['Submandibular gland', 398, 494, 'Wraps around the back edge of the mylohyoid. Its duct opens beside the lingual frenulum.', ['submandibular', 'submaxillary gland', 'submandibular salivary gland']],
            ['Splenius capitis', 759, 735, 'Seen between the sternocleidomastoid and the trapezius in the posterior triangle.', ['splenius']]
          ]
        }
      ]
    },
    {
      id: 'arteries', name: 'Arteries of the head & neck', about: 'The carotids, the branches of the external carotid, and the supply of the teeth and jaws.', thumb: '50% 50%',
      views: [
        {
          id: 'deep', name: 'Deep face', img: 'artery-deep', w: 1300, h: 1472, alt: 'Side of the face, facing right, opened to show red vessels deep to the jaw', source: `${SOBOTTA}, vol. 3, Fig. 543; ${CLEANED}`,
          hint: 'The head faces right. Part of the ramus is removed and the mandibular canal is open. Arteries are red and nerves are yellow.',
          pins: [
            ['Maxillary artery', 306, 721, 'The larger terminal branch of the external carotid. Passes deep to the neck of the mandible and supplies the teeth, jaws, palate and nasal cavity.', ['internal maxillary artery', 'maxillary'], 'r'],
            ['Transverse facial artery', 277, 655, 'A branch of the superficial temporal. Crosses the masseter between the zygomatic arch and the parotid duct. Cut short here.', ['transverse facial']],
            ['Inferior alveolar artery', 395, 835, 'Enters the mandibular foramen with its nerve and supplies the lower teeth. Its mental branch leaves at the mental foramen.', ['inferior alveolar', 'inferior dental artery', 'iaa'], 'r'],
            ['External carotid artery', 194, 888, 'Ends behind the neck of the mandible by dividing into the maxillary and superficial temporal arteries.', ['external carotid', 'eca']],
            ['Superficial temporal artery', 218, 520, 'The smaller terminal branch of the external carotid. Its pulse can be felt in front of the ear.', ['superficial temporal', 'sta']],
            ['Anterior deep temporal artery', 691, 474, 'A branch of the maxillary artery that runs up between the temporalis and the skull.', ['anterior deep temporal']],
            ['Posterior deep temporal artery', 540, 417, 'A branch of the maxillary artery to the back part of the temporalis.', ['posterior deep temporal'], 'r'],
            ['Buccal artery', 572, 693, 'A branch of the maxillary artery. Runs with the buccal nerve to the buccinator and cheek.', ['buccal', 'buccinator artery', 'long buccal artery'], 'r'],
            ['Posterior superior alveolar artery', 704, 642, 'Enters the back of the maxilla to supply the upper molars and premolars. It can be injured during a posterior superior alveolar block, causing a haematoma.', ['posterior superior alveolar', 'psa', 'psa artery', 'posterior superior dental artery']],
            ['Facial artery', 858, 1023, 'Crosses the lower border of the mandible in front of the masseter, then climbs towards the inner corner of the eye.', ['external maxillary artery', 'facial']],
            ['Submental artery', 659, 1305, 'A branch of the facial artery that runs forwards below the mylohyoid towards the chin.', ['submental']],
            ['Middle temporal artery', 289, 417, 'A branch of the superficial temporal that pierces the temporal fascia to reach the temporalis.', ['middle temporal']],
            ['Posterior auricular artery', 140, 752, 'A branch of the external carotid that runs up behind the ear.', ['posterior auricular']],
            ['Occipital artery', 103, 862, 'Leaves the back of the external carotid and runs to the back of the scalp.', ['occipital']],
            ['Internal carotid artery', 171, 1339, 'Gives no branches in the neck. Enters the skull through the carotid canal.', ['internal carotid', 'ica']]
          ]
        },
        {
          id: 'neck', name: 'Neck', img: 'artery-neck', w: 1200, h: 1553, alt: 'Left side of the neck, chin raised, opened to show red vessels', source: `${SOBOTTA}, vol. 3, Fig. 539; ${CLEANED}`,
          hint: 'The chin points left and up. The large blue vein has been cut away; black crosses mark its cut ends.',
          pins: [
            ['External carotid artery', 424, 753, 'Supplies the face, jaws, scalp and most of the neck. At its start it lies in front of the internal carotid.', ['external carotid', 'eca']],
            ['Internal carotid artery', 447, 797, 'Runs up to the carotid canal without branching in the neck. Supplies the brain and the eye.', ['internal carotid', 'ica'], 'r'],
            ['Common carotid artery', 378, 1051, 'Usually divides at the upper border of the thyroid cartilage. Lies in the carotid sheath with the internal jugular vein and vagus nerve.', ['common carotid', 'cca']],
            ['Superior thyroid artery', 354, 878, 'Usually the first branch from the front of the external carotid. Runs down to the thyroid gland.', ['superior thyroid']],
            ['Facial artery', 384, 574, 'Grooves the submandibular gland, then hooks over the lower border of the mandible to reach the face.', ['external maxillary artery', 'facial']],
            ['Submental artery', 244, 516, 'The largest branch of the facial artery in the neck. Runs forwards below the mandible.', ['submental']],
            ['Occipital artery', 696, 698, 'Runs back under the muscles attached to the mastoid process to reach the scalp.', ['occipital']],
            ['Vertebral artery', 429, 1252, 'The first part of the subclavian gives it off. It climbs through the transverse foramina and enters the foramen magnum.', ['vertebral'], 'r'],
            ['Thyrocervical trunk', 451, 1317, 'A short branch of the subclavian. It gives the inferior thyroid artery and branches to the neck and shoulder.', ['thyrocervical', 'thyrocervical artery'], 'r'],
            ['Subclavian artery', 422, 1366, 'Arches over the first rib behind the scalenus anterior and continues as the axillary artery.', ['subclavian']],
            ['Ascending cervical artery', 440, 1163, 'A small branch that climbs the front of the neck muscles, usually from the inferior thyroid artery.', ['ascending cervical'], 'r']
          ]
        },
        {
          id: 'surface', name: 'Surface', img: 'vessels-surface', w: 1200, h: 1513, alt: 'Side of the head, facing right, with the skin removed to show red and blue vessels', source: `${SOBOTTA}, vol. 3, Fig. 542; labels checked against Fig. 541`,
          hint: 'The head faces right. Every pin here is on a red vessel, an artery.',
          pins: [
            ['Superficial temporal artery', 548, 633, 'Comes out of the top of the parotid gland in front of the ear and divides into frontal and parietal branches.', ['superficial temporal', 'sta']],
            ['Frontal branch of superficial temporal artery', 619, 559, 'Winds forwards across the temple to the forehead.', ['frontal branch', 'frontal branch of superficial temporal', 'anterior branch of superficial temporal artery']],
            ['Parietal branch of superficial temporal artery', 514, 413, 'Runs up and back over the side of the head.', ['parietal branch', 'parietal branch of superficial temporal', 'posterior branch of superficial temporal artery']],
            ['Transverse facial artery', 686, 744, 'Leaves the front of the parotid gland and runs forwards above the parotid duct.', ['transverse facial']],
            ['Angular artery', 1025, 653, 'The last part of the facial artery, beside the nose. It joins branches of the ophthalmic artery near the eye.', ['angular']],
            ['Facial artery', 861, 948, 'Takes a winding course across the cheek, in front of the facial vein. Its pulse can be felt where it crosses the mandible.', ['external maxillary artery', 'facial']],
            ['Occipital artery', 118, 547, 'Reaches the scalp at the back of the head beside the greater occipital nerve.', ['occipital']]
          ]
        }
      ]
    },
    {
      id: 'veins', name: 'Veins of the head & neck', about: 'The jugular veins, the veins of the face, and the pterygoid plexus.', thumb: '50% 45%',
      views: [
        {
          id: 'surface', name: 'Surface', img: 'vessels-surface', w: 1200, h: 1513, alt: 'Side of the head, facing right, with the skin removed to show red and blue vessels', source: `${SOBOTTA}, vol. 3, Fig. 542; labels checked against Fig. 541`,
          hint: 'The head faces right. Every pin here is on a blue vessel, a vein.',
          pins: [
            ['Superficial temporal vein', 573, 611, 'Drains the side of the scalp and runs down into the parotid gland, where it joins the maxillary vein.', ['superficial temporal']],
            ['Facial vein', 757, 966, 'Lies behind the facial artery and takes a straighter course.', ['anterior facial vein', 'facial']],
            ['Retromandibular vein', 573, 1046, 'Formed in the parotid gland by the superficial temporal and maxillary veins. Divides into anterior and posterior parts.', ['posterior facial vein', 'retromandibular']],
            ['External jugular vein', 528, 1068, 'Forms below the parotid gland and runs down over the sternocleidomastoid. The branch seen here comes from behind the ear and scalp.', ['external jugular', 'ejv']],
            ['Occipital vein', 102, 547, 'Drains the back of the scalp, next to the occipital artery.', ['occipital']],
            ['Angular vein', 1021, 593, 'Begins at the inner corner of the eye and becomes the facial vein. It connects with the ophthalmic veins, so infection can reach the cavernous sinus.', ['angular']]
          ]
        },
        {
          id: 'deep', name: 'Deep face', img: 'vein-deep', w: 1300, h: 1471, alt: 'Side of the face, facing right, opened to show blue vessels deep to the jaw', source: `${SOBOTTA}, vol. 3, Fig. 592; ${CLEANED}`,
          hint: 'The head faces right. Part of the ramus is removed, and the coronoid process is turned up with the muscle attached to it. Veins are blue.',
          pins: [
            ['Internal jugular vein', 438, 1265, 'The main vein of the head and neck. Starts at the jugular foramen and runs down in the carotid sheath.', ['internal jugular', 'ijv']],
            ['Submental vein', 531, 1314, 'Runs back below the mandible from the chin to join the facial vein.', ['submental'], 'r'],
            ['Facial vein', 769, 1001, 'Drains the face and crosses the lower border of the mandible behind the facial artery.', ['anterior facial vein', 'facial']],
            ['Pterygoid venous plexus', 524, 676, 'A network around the pterygoid muscles. It connects with the cavernous sinus, so infection from the teeth can spread to it.', ['pterygoid plexus', 'pterygoid plexus of veins'], 'r'],
            ['Retromandibular vein', 237, 895, 'Runs down behind the ramus, beside the external carotid artery.', ['posterior facial vein', 'retromandibular']],
            ['Maxillary vein', 326, 777, 'A short vein that drains the pterygoid plexus into the retromandibular vein.', ['internal maxillary vein', 'maxillary']],
            ['Superficial temporal vein', 251, 539, 'Runs down in front of the ear, beside the artery of the same name.', ['superficial temporal']],
            ['Middle temporal vein', 320, 433, 'Drains the temporalis and joins the superficial temporal vein above the zygomatic arch.', ['middle temporal']],
            ['Deep facial vein', 776, 737, 'Links the pterygoid plexus to the facial vein across the buccinator.', ['deep facial', 'facial anastomotic vein']]
          ]
        },
        {
          id: 'neck', name: 'Neck', img: 'vein-neck', w: 1300, h: 1354, alt: 'Front of the neck with the chin raised, opened to show blue vessels', source: `${SOBOTTA}, vol. 3, Fig. 593; ${CLEANED}`,
          hint: 'The neck faces you. On the right of the picture a large muscle has been removed to show the deeper veins.',
          pins: [
            ['Facial vein', 905, 330, 'Crosses the lower border of the mandible into the neck and is joined there by part of the retromandibular vein.', ['anterior facial vein', 'facial']],
            ['Common facial vein', 901, 489, 'Formed by the facial vein and the front part of the retromandibular vein. Opens into the internal jugular.', ['common facial']],
            ['Internal jugular vein', 874, 862, 'Joins the subclavian vein behind the inner end of the clavicle to form the brachiocephalic vein.', ['internal jugular', 'ijv']],
            ['External jugular vein', 394, 809, 'Crosses the sternocleidomastoid just under the skin and usually ends in the subclavian vein.', ['external jugular', 'ejv']],
            ['Anterior jugular vein', 725, 1103, 'Runs down near the midline of the neck. Its size and course vary a great deal.', ['anterior jugular', 'ajv']],
            ['Submental vein', 501, 358, 'Runs below the mandible. Here it connects the facial vein with the anterior jugular vein.', ['submental']],
            ['Superior thyroid vein', 854, 690, 'Drains the upper part of the thyroid gland into the internal jugular vein.', ['superior thyroid']],
            ['Jugular venous arch', 740, 1268, 'Joins the two anterior jugular veins just above the sternum. It can bleed during a low tracheostomy.', ['jugular arch', 'venous jugular arch']],
            ['Transverse cervical vein', 269, 1187, 'Crosses the lower part of the neck and here joins the end of the external jugular vein.', ['transverse cervical']]
          ]
        }
      ]
    }
  ]
  const NEXT = [['Cranial nerves', 'Course, foramina and supply']]
  const SOURCES = [
    ['Sobotta J, McMurrich JP. Atlas and Text-book of Human Anatomy, vol. 1. Philadelphia: Saunders; 1914.', 'The drawings of bones and muscles, and the labels used to place their pins. Out of copyright; scan from the Internet Archive.', 'https://archive.org/details/atlastextbookofh01sobouoft'],
    ['Sobotta J, McMurrich JP. Atlas and Text-book of Human Anatomy, vol. 3. Philadelphia: Saunders; 1907, reprinted 1914.', 'The drawings of arteries and veins, and the labels used to place their pins. Out of copyright; scan from the Internet Archive.', 'https://archive.org/details/atlasandtextboo02thomgoog'],
    ['Gray H. Anatomy of the Human Body, 20th ed. Philadelphia: Lea & Febiger; 1918.', 'Second check on the mandible and skull base (Figs. 176, 177, 187, 190 and 193), and the course of the mandibular canal. Public domain.', 'https://archive.org/details/anatomyofhumanbo1918gray']
  ]
  for (const t of TOPICS) for (const v of t.views) {
    v.topic = t.id; v.key = `${t.id}/${v.id}`
    v.pins = v.pins.map(([name, x, y, note, also, side]) => ({ id: name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, ''), name, x, y, note, also, side: side || (x < v.w / 2 ? 'l' : 'r') }))
    // Numbered down the left, then down the right, which is how the badges are laid out.
    v.pins.sort((a, b) => a.side.localeCompare(b.side) || a.y - b.y).forEach((p, i) => { p.n = i + 1 })
  }

  // ---------- answers and scoring ----------
  const plain = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim()
  const pool = view => TOPICS.find(t => t.id === view.topic).views.flatMap(v => v.pins)
  function distance(a, b) {
    let row = [...b].map((_, i) => i + 1)
    row.unshift(0)
    for (let i = 1; i <= a.length; i++) {
      const next = [i]
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      row = next
    }
    return row[b.length]
  }
  const nearest = (said, pin) => Math.min(...[pin.name, ...pin.also].map(n => distance(said, plain(n))))
  /** Exact names and accepted synonyms, or a small slip in a long word, unless it is closer to another structure. */
  function matches(view, pin, text) {
    const said = plain(text); if (!said) return false
    const off = nearest(said, pin)
    if (!off) return true
    if (off > (said.length >= 12 ? 2 : said.length >= 7 ? 1 : 0)) return false
    return pool(view).every(p => p.name === pin.name || nearest(said, p) > off)
  }
  /** The right name and three others from the same plate, in an order that does not change between visits. */
  function options(view, pin) {
    const seed = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
    const order = list => [...list].sort((a, b) => seed(pin.id + a) - seed(pin.id + b))
    // Leave out anything that would also be a fair answer, such as the condylar process for its head.
    const names = pins => order(new Set(pins.filter(p => p.name !== pin.name && !matches(view, pin, p.name) && !p.also.some(a => pin.also.includes(a))).map(p => p.name)))
    const near = names(view.pins)
    return order([pin.name, ...[...near, ...names(pool(view)).filter(n => !near.includes(n))].slice(0, 3)])
  }
  function score(view, answers) {
    const done = view.pins.filter(p => answers[p.id]), right = done.filter(p => answers[p.id].ok).length
    return { total: view.pins.length, done: done.length, right, missed: done.length - right, left: view.pins.length - done.length }
  }

  // ---------- layout ----------
  /** Where the plate and the badges go, in CSS pixels. Badges sit outside the plate so they never cover it. */
  function layout(view, width, margin, gap = 48) {
    const w = width - margin * 2, k = w / view.w, tall = Math.max(...['l', 'r'].map(s => view.pins.filter(p => p.side === s).length)) * gap
    const h = Math.max(view.h * k, tall), top = (h - view.h * k) / 2, pins = []
    for (const side of ['l', 'r']) {
      const col = view.pins.filter(p => p.side === side).map(p => ({ id: p.id, side, x: margin + p.x * k, y: top + p.y * k }))
      let at = gap / 2
      for (const p of col) { p.by = Math.max(p.y, at); at = p.by + gap }
      at = h - gap / 2
      for (const p of [...col].reverse()) { p.by = Math.min(p.by, at); at = p.by - gap }
      for (const p of col) p.bx = side === 'l' ? margin - 26 : width - margin + 26
      pins.push(...col)
    }
    return { width, height: h, left: margin, top, w, h: view.h * k, k, pins }
  }

  // ---------- page ----------
  const MODES = [['learn', 'Learn'], ['labels', 'Labels'], ['practice', 'Practice']]
  let view = null, mode = 'learn', active = null, typing = false, zoomed = false, bound = false, shown = false, drawn = 0, owner = null, saved = {}
  const user = () => typeof currentUser === 'undefined' || !currentUser ? 'guest' : currentUser.id
  const store = () => `dentalos.anatomy.${owner}`
  function load() {
    if (owner === user()) return
    owner = user(); view = null; active = null; saved = {}
    try { saved = JSON.parse(sessionStorage.getItem(store())) || {} } catch { /* private mode: progress lasts until the page closes */ }
  }
  function keep() { try { sessionStorage.setItem(store(), JSON.stringify(saved)) } catch { /* see load */ } }
  const answers = (v = view) => saved[v.key] ||= {}
  const src = v => `anatomy/${v.img}.webp`
  const pinOf = id => view.pins.find(p => p.id === id)
  const press = (label, attrs, on) => `<button type="button" ${attrs} aria-pressed="${!!on}">${label}</button>`
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

  function landing() {
    $('anatomyhead').hidden = false
    $('anatomybody').innerHTML = `<div class="labcards">${TOPICS.map(t => {
      const s = t.views.map(v => score(v, answers(v))).reduce((a, b) => ({ total: a.total + b.total, done: a.done + b.done, right: a.right + b.right }))
      return `<button type="button" class="labcard" data-topic="${t.id}"><img src="${src(t.views[0])}" alt="" width="${t.views[0].w}" height="${t.views[0].h}" style="object-position:${t.thumb}"><span><b>${esc(t.name)}</b><em>${esc(t.about)}</em><small>${t.views.length === 1 ? '1 view' : t.views.length + ' views'} · ${s.total} markers${s.done ? ` · ${s.right} of ${s.total} correct` : ''}</small></span></button>`
    }).join('')}</div>
    <div class="sectionhead"><h2>Coming next</h2></div><ul class="labnext">${NEXT.map(([n, d]) => `<li><b>${n}</b><span>${d}</span></li>`).join('')}</ul>${sources()}`
  }
  const sources = () => `<details class="labsources"><summary>Sources and anatomical references</summary>${SOURCES.map(([ref, use, url]) => `<p>${esc(ref)} <br>${esc(use)} <a href="${url}" target="_blank" rel="noopener">Open the source</a></p>`).join('')}
    <p>Older names have been updated to current terms. The notes are short study summaries written for DentalOS; they have not been reviewed by the authors above or by your university. Bones vary, so check details against your course material.</p></details>`

  function open(next, how = mode) {
    const other = view?.topic !== next.topic
    view = next; mode = how; zoomed = false
    active = mode === 'practice' ? (view.pins.find(p => !answers()[p.id]) || null)?.id || null : null
    const t = TOPICS.find(t => t.id === view.topic)
    $('anatomyhead').hidden = true
    $('anatomybody').innerHTML = `<button type="button" class="ghost labback" data-lab="home">← All topics</button>
      <h1 id="labtitle" tabindex="-1">${esc(t.name)}</h1>
      ${t.views.length > 1 ? `<div class="chips labviews" role="group" aria-label="View">${t.views.map(v => press(v.name, `data-view="${v.id}"`, v === view)).join('')}</div>` : ''}
      <div class="seg" role="group" aria-label="Mode">${MODES.map(([m, label]) => press(label, `data-mode="${m}"`, m === mode)).join('')}</div>
      <div class="labgrid ${mode}"><div><div class="labscroll" id="labscroll"><div class="labfig" id="labfig"></div></div>
        <div class="labtools"><span>${esc(view.hint)}${view.aside && mode !== 'practice' ? ' ' + esc(view.aside) : ''}</span><button type="button" class="outline" id="labzoom" aria-pressed="false">Enlarge</button></div>
        ${view.schematic ? `<div class="note warn">${esc(view.schematic)}</div>` : ''}<p class="labcredit">${esc(view.source)}</p></div>
        <div id="labpanel"></div></div>${sources()}`
    figure(); panel()
    // `hint` shows in every mode, so it must not name anything pinned; `aside` is hidden in Practice.
    if (other) { scrollTo(0, 0); $('labtitle').focus({ preventScroll: true }) }
  }

  function figure() {
    const box = $('labscroll'); drawn = box.clientWidth
    if (!drawn) return
    const names = mode === 'labels' && drawn >= 560
    const L = layout(view, zoomed ? drawn * 2 : drawn, names ? 170 : 50)
    const at = id => L.pins.find(p => p.id === id)
    $('labfig').style.cssText = `width:${L.width}px;height:${L.height}px`
    $('labfig').innerHTML = `<div class="skel labload" id="labload" style="left:${L.left}px;top:${L.top}px;width:${L.w}px;height:${L.h}px"></div>
      <img id="labimg" src="${src(view)}" alt="${esc(view.alt)}" draggable="false" style="left:${L.left}px;top:${L.top}px;width:${L.w}px;height:${L.h}px">
      <svg class="lablines" width="${L.width}" height="${L.height}" aria-hidden="true">
        ${view.line ? `<path class="canal" transform="translate(${L.left} ${L.top}) scale(${L.k})" d="${view.line}"/>` : ''}
        ${L.pins.map(p => `<g data-line="${p.id}"><path class="halo" d="M${p.bx} ${p.by}L${p.x} ${p.y}"/><path d="M${p.bx} ${p.by}L${p.x} ${p.y}"/><circle cx="${p.x}" cy="${p.y}" r="4.5"/></g>`).join('')}</svg>
      ${view.pins.map(p => { const q = at(p.id); return `<button type="button" class="pin" data-pin="${p.id}" style="left:${q.bx}px;top:${q.by}px"><i>${p.n}</i></button>${names ? `<span class="pinname ${q.side}" aria-hidden="true" style="top:${q.by}px">${esc(p.name).replace(/(cleido|retro|stylo|occipito)(?=[mf])/gi, '$1&shy;')}</span>` : ''}` }).join('')}`
    const img = $('labimg'), box2 = $('labfig')
    img.onload = () => $('labload')?.remove()
    img.onerror = () => { box2.style.cssText = ''; box2.innerHTML = '<div class="err" role="alert">This picture did not load. Check your connection.<br><button type="button" class="outline" data-lab="reload">Try again</button></div>' }
    if (img.complete && img.naturalWidth) img.onload()
    $('labzoom').textContent = zoomed ? 'Fit to screen' : 'Enlarge'; $('labzoom').setAttribute('aria-pressed', String(zoomed))
    mark()
    if (zoomed) { const p = at(active) || { x: L.width / 2, y: 0 }; box.scrollLeft = p.x - drawn / 2 }
  }
  function mark() {
    for (const p of view.pins) {
      const b = document.querySelector(`#labfig [data-pin="${p.id}"]`), g = document.querySelector(`#labfig [data-line="${p.id}"]`), a = mode === 'practice' && answers()[p.id]
      if (!b) return
      const on = p.id === active, state = a ? (a.ok ? 'right' : 'wrong') : ''
      b.className = `pin ${on ? 'on' : ''} ${state}`; g.setAttribute('class', `${on ? 'on' : ''} ${state}`)
      b.firstChild.textContent = a ? (a.ok ? '✓' : '✕') : p.n
      b.setAttribute('aria-pressed', String(on))
      b.setAttribute('aria-label', mode === 'practice' ? `Marker ${p.n}, ${a ? `${a.ok ? 'correct' : 'missed'}: ${p.name}` : 'not answered'}` : mode === 'labels' || on ? `Marker ${p.n}: ${p.name}` : `Marker ${p.n}, show name`)
    }
  }

  /** A magnified piece of the same plate around the pin: small foramina are hard to see on a phone. */
  function closeup(p) {
    const r = Math.min(view.h, view.w) * .15
    return `<svg class="labclose" viewBox="${p.x - r * 1.9} ${p.y - r} ${r * 3.8} ${r * 2}" role="img" aria-label="Close-up of marker ${p.n}"><image href="${src(view)}" width="${view.w}" height="${view.h}"/>${view.line ? `<path class="canal" d="${view.line}"/>` : ''}<circle class="halo" cx="${p.x}" cy="${p.y}" r="${r * .17}"/><circle cx="${p.x}" cy="${p.y}" r="${r * .17}"/></svg>`
  }
  function panel() {
    const p = active && pinOf(active), box = $('labpanel')
    if (mode === 'labels') {
      box.innerHTML = `<div class="panel"><h2>Key</h2><ol class="labkey">${view.pins.map(q => `<li><button type="button" data-pin="${q.id}" aria-pressed="${q.id === active}"><i>${q.n}</i>${esc(q.name)}</button></li>`).join('')}</ol></div>${p ? `<div class="panel" id="labfact">${closeup(p)}<h2>${p.n}. ${esc(p.name)}</h2><p>${esc(p.note)}</p></div>` : ''}`
    } else if (mode === 'learn') {
      box.innerHTML = `<div class="panel" id="labfact" aria-live="polite">${p ? `${closeup(p)}<h2>${p.n}. ${esc(p.name)}</h2><p>${esc(p.note)}</p><div class="row"><button type="button" class="outline" data-step="-1">Previous</button><button type="button" class="outline" data-step="1">Next</button></div>`
        : `<h2>Tap a number</h2><p>Say the name to yourself first, then tap to check. There are ${view.pins.length} markers on this view.</p><button type="button" class="outline" data-step="1">Start at 1</button>`}</div>`
    } else quiz(box, p)
  }
  function quiz(box, p) {
    const s = score(view, answers()), a = p && answers()[p.id]
    const head = `<div class="labscore"><b>${s.right} correct</b><span>${s.done} of ${s.total} answered</span></div><div class="meter" role="progressbar" aria-label="Markers answered" aria-valuemin="0" aria-valuemax="${s.total}" aria-valuenow="${s.done}"><i style="width:${s.done / s.total * 100}%"></i></div>`
    const again = `<div class="row">${s.missed ? `<button type="button" class="${s.left ? 'outline' : 'primary'}" data-lab="retry">Retry ${s.missed} missed</button>` : ''}${s.done ? '<button type="button" class="outline" data-lab="reset">Reset</button>' : ''}</div>`
    const finish = s.left ? '' : `<div class="panel labdone"><h2>${s.missed ? `${s.right} of ${s.total} correct` : 'All correct'}</h2><p>${s.missed ? 'Tap a ✕ to see what it was, or go again on the ones you missed.' : 'You named every marker on this view.'}</p>${again}</div>`
    let body = ''
    if (p && a) body = `<div class="panel" id="labfact">${closeup(p)}<div role="status"><p class="labverdict ${a.ok ? 'right' : 'wrong'}">${a.ok ? '✓ Correct' : '✕ Not this one'}</p><h2>${p.n}. ${esc(p.name)}</h2>${a.ok ? '' : `<p>You answered: ${esc(a.said)}</p>`}<p>${esc(p.note)}</p></div>${s.left ? '<button type="button" class="primary" data-lab="next">Next marker</button>' : ''}</div>`
    else if (p) body = `<div class="panel" id="labfact">${closeup(p)}<h2>What is marker ${p.n}?</h2>${typing
      ? `<form id="labform"><label class="field"><span>Your answer</span><input id="labsaid" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" maxlength="80"></label><button class="primary">Check</button></form>`
      : options(view, p).map(o => `<button type="button" class="opt" data-answer="${esc(o)}">${esc(o)}</button>`).join('')}
      <button type="button" class="ghost" data-lab="typing">${typing ? 'Choose from a list instead' : 'Type the answer instead'}</button></div>`
    box.innerHTML = `<div class="labprogress">${head}</div>${finish}${body}${finish ? '' : again}`
  }

  // ---------- actions ----------
  function choose(id, from) {
    active = id; mark(); panel()
    if (zoomed) $('labscroll').scrollTo({ left: parseFloat(document.querySelector(`#labfig [data-line="${id}"] circle`).getAttribute('cx')) - drawn / 2, behavior: calm() })
    if (from === 'key') document.querySelector(`.labkey [data-pin="${id}"]`).focus({ preventScroll: true })
    $('labfact')?.scrollIntoView({ block: 'nearest', behavior: calm() })
  }
  function answer(text) {
    const p = pinOf(active); if (!p || answers()[p.id] || !plain(text)) return
    answers()[p.id] = { ok: matches(view, p, text), said: text.trim() }
    keep(); mark(); panel()
    const next = document.querySelector('[data-lab="next"]') || document.querySelector('.labdone button'); next?.focus({ preventScroll: true })
    $('labfact').scrollIntoView({ block: 'nearest', behavior: calm() })
  }
  function step(by) {
    const at = view.pins.findIndex(p => p.id === active), n = view.pins.length
    choose(view.pins[at < 0 ? 0 : (at + by + n) % n].id)
    document.querySelector(`#labpanel [data-step="${by}"]`).focus({ preventScroll: true })
  }
  function nextOpen() {
    const at = view.pins.findIndex(p => p.id === active), order = [...view.pins.slice(at + 1), ...view.pins.slice(0, at + 1)]
    const p = order.find(p => !answers()[p.id]); if (!p) return
    choose(p.id); (typing ? $('labsaid') : document.querySelector('#labpanel .opt'))?.focus({ preventScroll: true })
  }
  const acts = {
    home() { const t = view.topic; view = null; landing(); scrollTo(0, 0); document.querySelector(`[data-topic="${t}"]`).focus({ preventScroll: true }) },
    reload: figure, next: nextOpen,
    typing() { typing = !typing; panel(); (typing ? $('labsaid') : document.querySelector('#labpanel .opt')).focus({ preventScroll: true }) },
    retry() { for (const p of view.pins) if (answers()[p.id]?.ok === false) delete answers()[p.id]; keep(); active = null; nextOpen() },
    reset() { saved[view.key] = {}; keep(); active = null; nextOpen() }
  }
  function bind() {
    const root = $('page-anatomy')
    root.addEventListener('click', e => {
      const b = e.target.closest('button'), d = b?.dataset
      if (!b) {
        // A tap on the plate picks the closest marked point, if one is near.
        const fig = e.target.closest('#labfig'); if (!fig || !$('labimg')) return
        const box = fig.getBoundingClientRect(), near = [...fig.querySelectorAll('[data-line]')].map(g => { const c = g.querySelector('circle'); return [Math.hypot(c.getAttribute('cx') - (e.clientX - box.left), c.getAttribute('cy') - (e.clientY - box.top)), g.dataset.line] }).sort((a, b) => a[0] - b[0])[0]
        if (near[0] < 26) choose(near[1])
      } else if (d.topic) open(TOPICS.find(t => t.id === d.topic).views[0])
      else if (d.view || d.mode) {
        open(d.view ? TOPICS.find(t => t.id === view.topic).views.find(v => v.id === d.view) : view, d.mode || mode)
        document.querySelector(d.view ? `#page-anatomy [data-view="${d.view}"]` : `#page-anatomy [data-mode="${d.mode}"]`).focus({ preventScroll: true })
      }
      else if (d.pin) choose(d.pin, b.closest('.labkey') && 'key')
      else if (d.step) step(+d.step)
      else if (d.answer) answer(d.answer)
      else if (b.id === 'labzoom') { zoomed = !zoomed; figure() }
      else if (d.lab) acts[d.lab]()
    })
    root.addEventListener('submit', e => { e.preventDefault(); answer($('labsaid').value) })
    new ResizeObserver(() => { if (view && $('labscroll') && $('labscroll').clientWidth && $('labscroll').clientWidth !== drawn) figure() }).observe(root)
  }

  return {
    TOPICS, SOURCES, NEXT, matches, options, score, layout,
    onPage(p) {
      shown = p === 'anatomy'
      if (!shown) return
      if (!bound) { bound = true; bind() }
      load()
      view ? open(view) : landing()
    },
    /** The page can be drawn before the account is known; switch to that account's progress once it is. */
    onSession() {
      if (owner === user()) return
      load()
      if (shown) landing()
    }
  }
})()
