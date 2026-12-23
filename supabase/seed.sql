-- ============================================================================
-- Interior Materials Master SKU Catalog (40 Audit-Ready 2026 GST 2.0 SKUs)
-- 7 Interior Families: plywood, laminates, doors, panels, tiles, glue, tapes
-- Includes exact Dual-UOM conversion factors, Tier A/B/C, 5% GST exceptions,
-- 7-segment SKU codes, indicative 2026 MRPs, and Indian counter slang aliases.
-- ============================================================================

TRUNCATE TABLE master_catalog RESTART IDENTITY CASCADE;

INSERT INTO master_catalog (category, brand, item_name, hsn_code, gst_rate, base_uom, specs) VALUES
  -- 1. STRUCTURAL INTERIOR BOARDS & ENGINEERED WOOD SUBSTRATES
  ('plywood', 'CenturyPly', 'Sainik 710 Marine BWP Plywood 18mm 8x4', '4412', 18.00, 'sheet',
   '{"sku_code":"BRD-PLY-CEN-S710-18MM-08X04-PLAN","tier":"A","mrp":3904,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":false,"aliases":["3/4 inch ply","century 18mm","sainik 710","18mm patra","marine ply"]}'),
  ('plywood', 'CenturyPly', 'Sainik MR Commercial Plywood 12mm 8x4', '4412', 18.00, 'sheet',
   '{"sku_code":"BRD-PLY-CEN-SMR1-12MM-08X04-PLAN","tier":"A","mrp":2240,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":false,"aliases":["12mm ply","half inch ply","sainik mr"]}'),
  ('plywood', 'CenturyPly', 'Club Prime BWP Plywood 19mm 8x4', '4412', 18.00, 'sheet',
   '{"sku_code":"BRD-PLY-CEN-CLBP-19MM-08X04-PLAN","tier":"A","mrp":5472,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":false,"aliases":["club prime","19mm board","3/4 inch ply"]}'),
  ('plywood', 'Greenply', 'Ecotec 710 BWP Blockboard 19mm 8x4', '4412', 18.00, 'sheet',
   '{"sku_code":"BRD-BLK-GRN-E710-19MM-08X04-PLAN","tier":"A","mrp":3680,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":false,"aliases":["19mm blockboard","19mm board","greenply board"]}'),
  ('plywood', 'Action TESA', 'HDHMR High Density Moisture Resistant Board 18mm 8x4', '4411', 18.00, 'sheet',
   '{"sku_code":"BRD-HDH-ACT-HDHM-18MM-08X04-PLAN","tier":"A","mrp":2688,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":false,"aliases":["green board","moisture board","hdhmr 18mm","action tesa green"]}'),
  ('plywood', 'Greenpanel', 'Plain MDF Interior Grade 12mm 8x4', '4411', 18.00, 'sheet',
   '{"sku_code":"BRD-MDF-GPN-INTR-12MM-08X04-PLAN","tier":"A","mrp":1792,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":false,"aliases":["12mm mdf","plain mdf"]}'),
  ('plywood', 'Action TESA', 'Prelam Particle Board (PLPB) BSL 18mm 8x6', '4410', 18.00, 'sheet',
   '{"sku_code":"BRD-PLP-ACT-BSL0-18MM-08X06-WHTE","tier":"A","mrp":2400,"alt_uom":"sqft","conversion_factor":48,"track_batch_shade":false,"aliases":["plpb","particle board","prelam board 8x6"]}'),
  ('plywood', 'Action TESA', 'Bagasse Crop-Residue Eco Particle Board 12mm 8x4', '4410', 5.00, 'sheet',
   '{"sku_code":"BRD-ECO-ACT-BAGS-12MM-08X04-PLAN","tier":"C","mrp":960,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":false,"aliases":["bagasse board","5% gst board","eco board"]}'),
  ('plywood', 'Alstone', 'WPC Foam Board Hybrid 0.66 Density 18mm 8x4', '3925', 18.00, 'sheet',
   '{"sku_code":"BRD-WPC-ALS-HYBR-18MM-08X04-WHTE","tier":"A","mrp":5600,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":false,"aliases":["wpc 18mm","pvc foam board","sink board","alstone wpc"]}'),

  -- 2. DECORATIVE SURFACE OVERLAYS & EDGE FINISHES
  ('laminates', 'Greenlam', 'Decoliner Frosty White Inner Laminate 0.80mm 8x4', '4823', 18.00, 'sheet',
   '{"sku_code":"OVR-LIN-GRL-DECO-08MM-08X04-WHTE","tier":"A","mrp":520,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":false,"aliases":["inner mica","liner","white liner","0.8 liner"]}'),
  ('laminates', 'Merino', 'Decorative HPL Suede/Gloss Sunmica 1.0mm 8x4', '4823', 18.00, 'sheet',
   '{"sku_code":"OVR-HPL-MER-STD1-10MM-08X04-SUED","tier":"C","mrp":1550,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":true,"aliases":["sunmica","mica","1mm laminate","merino mica"]}'),
  ('laminates', 'Euro Pratik', 'Corriano PVC Bendable Laminate 1.25mm 8x4', '3921', 18.00, 'sheet',
   '{"sku_code":"OVR-PVC-EUP-CORR-12MM-08X04-WOOD","tier":"C","mrp":2150,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":true,"aliases":["pvc laminate","90 degree mica","bendable mica"]}'),
  ('laminates', 'REHAU', 'RAUVISIO Brilliant 6H Acrylic Sheet 1.5mm 8x4', '39205119', 18.00, 'sheet',
   '{"sku_code":"OVR-ACR-REH-BRIL-15MM-08X04-GLOS","tier":"C","mrp":4200,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":true,"aliases":["acrylic sheet","mirror gloss","kitchen acrylic"]}'),
  ('laminates', 'CenturyVeneers', 'NatzuraWoods Natural Teak Veneer 4mm 8x4', '4412', 18.00, 'sheet',
   '{"sku_code":"OVR-VEN-CEN-NATZ-04MM-08X04-TEAK","tier":"C","mrp":5760,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":true,"aliases":["teak veneer","natural veneer","4mm veneer"]}'),

  -- 3. INTERIOR DOORS, MOULDED SKINS & WPC FRAMES
  ('doors', 'CenturyDoors', 'Sainik BWP Solid-Core Flush Door 32mm 81x36', '4418', 18.00, 'piece',
   '{"sku_code":"DOR-FLS-CEN-S710-32MM-81X36-PLAN","tier":"A","mrp":3150,"alt_uom":"sqft","conversion_factor":20.25,"track_batch_shade":false,"aliases":["flush door","32mm door","bedroom door","century door"]}'),
  ('doors', 'CenturyDoors', 'Panel Moulded / Membrane Door 30mm 81x36', '4418', 18.00, 'piece',
   '{"sku_code":"DOR-MLD-CEN-MEMB-30MM-81X36-TEAK","tier":"C","mrp":4850,"alt_uom":"sqft","conversion_factor":20.25,"track_batch_shade":false,"aliases":["moulded door","membrane door","skin door"]}'),
  ('doors', 'Alstone', 'WPC Solid Waterproof Bathroom Door 28mm 78x30', '3925', 18.00, 'piece',
   '{"sku_code":"DOR-WPC-ALS-SOLD-28MM-78X30-WHTE","tier":"A","mrp":3800,"alt_uom":"sqft","conversion_factor":16.25,"track_batch_shade":false,"aliases":["wpc door","bathroom door","waterproof door"]}'),
  ('doors', 'Ecoste', 'Readymade WPC Door Frame (Chowkat) 100x60mm 7ft Set', '3925', 18.00, 'set',
   '{"sku_code":"DOR-FRM-ECO-CHWK-100M-07FT0-DBLR","tier":"A","mrp":2650,"alt_uom":"rft","conversion_factor":17,"track_batch_shade":false,"aliases":["chowkat","pattam","wpc frame","door frame"]}'),

  -- 4. ARCHITECTURAL WALL PANELS, LOUVERS & DECORATIVE PROFILES
  ('panels', 'Euro Pratik', 'WPC Fluted Wall Louver 160x2900mm (9.5ft) 23mm', '39259090', 18.00, 'piece',
   '{"sku_code":"PNL-WPC-EUP-FLUT-23MM-16X29-WOOD","tier":"B","mrp":390,"alt_uom":"sqft","conversion_factor":5,"track_batch_shade":true,"aliases":["wpc louver","fluted panel","tv unit louver","9.5ft louver"]}'),
  ('panels', 'VOX', 'Linerio M-Line Charcoal/PS Wall Louver 122x3050mm', '39211100', 18.00, 'piece',
   '{"sku_code":"PNL-CHR-VOX-MLIN-12MM-12X30-TEAK","tier":"B","mrp":560,"alt_uom":"sqft","conversion_factor":4,"track_batch_shade":true,"aliases":["charcoal louver","ps louver","vox linerio"]}'),
  ('panels', 'Studio Global', 'UV PVC High-Gloss Marble Sheet 3.0mm 8x4', '3921', 18.00, 'sheet',
   '{"sku_code":"PNL-UVM-STG-MRBL-03MM-08X04-GLOS","tier":"B","mrp":1750,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":true,"aliases":["uv marble","pvc marble sheet","polygranite"]}'),
  ('panels', 'Alstone', 'Interior PE Aluminium Composite Panel (ACP) 3mm 8x4', '76061190', 18.00, 'sheet',
   '{"sku_code":"PNL-ACP-ALS-PE03-03MM-08X04-MRBL","tier":"C","mrp":2400,"alt_uom":"sqft","conversion_factor":32,"track_batch_shade":true,"aliases":["acp sheet","aluminium panel","interior acp"]}'),
  ('panels', 'Urbane Decor', 'Natural Rattan Cane Webbing Roll (5% GST)', '46021200', 5.00, 'roll',
   '{"sku_code":"PNL-RAT-URB-CANE-02MM-02X50-NATR","tier":"C","mrp":3200,"alt_uom":"sqft","conversion_factor":100,"track_batch_shade":false,"aliases":["rattan","cane webbing","jali roll","5% gst cane"]}'),
  ('panels', 'Steelx', 'SS 304 PVD Gold T-Patti Inlay Profile 12mm x 8ft', '73089090', 18.00, 'piece',
   '{"sku_code":"PNL-PAT-STX-S304-12MM-08FT0-GOLD","tier":"A","mrp":340,"alt_uom":"rft","conversion_factor":8,"track_batch_shade":false,"aliases":["t-patti","u-patti","gold patti","ss patti","inlay strip"]}'),

  -- 5. INTERIOR FLOORING SYSTEMS (EXACT METRIC COVERAGE + 5% BAMBOO EXCEPTION)
  ('tiles', 'Kajaria', 'Eternity GVT Statuario 600x1200mm (2 pc = 15.50 sqft)', '6907', 18.00, 'box',
   '{"sku_code":"FLR-GVT-KAJ-PREM-09MM-60X12-MATT","tier":"B","mrp":1850,"alt_uom":"sqft","conversion_factor":15.5,"track_batch_shade":true,"aliases":["2x4","farshi","statuario","kajaria 2x4","600x1200"]}'),
  ('tiles', 'Somany', 'Duragres PGVT Onyx Beige 600x600mm (4 pc = 15.50 sqft)', '6907', 18.00, 'box',
   '{"sku_code":"FLR-PGV-SOM-PREM-08MM-60X60-GLOS","tier":"B","mrp":1180,"alt_uom":"sqft","conversion_factor":15.5,"track_batch_shade":true,"aliases":["2x2","farshi","somany 2x2","600x600"]}'),
  ('tiles', 'Simpolo', 'Digital Ceramic Wall Tile 300x450mm (6 pc = 8.72 sqft)', '6907', 18.00, 'box',
   '{"sku_code":"FLR-CER-SIM-WALL-07MM-30X45-GLOS","tier":"B","mrp":480,"alt_uom":"sqft","conversion_factor":8.72,"track_batch_shade":true,"aliases":["12x18","bathroom wall tile","kitchen dado","300x450"]}'),
  ('tiles', 'Welspun', 'Click-N-Lock SPC Waterproof Flooring 5mm (18.69 sqft)', '39181090', 18.00, 'box',
   '{"sku_code":"FLR-SPC-WEL-CLCK-05MM-122X1-OAK0","tier":"B","mrp":2990,"alt_uom":"sqft","conversion_factor":18.69,"track_batch_shade":true,"aliases":["spc flooring","click lock","waterproof wooden floor"]}'),
  ('tiles', 'Action TESA', 'AC4 HDF Laminated Wooden Flooring 8mm', '4411', 18.00, 'box',
   '{"sku_code":"FLR-HDF-ACT-AC40-08MM-121X1-WALN","tier":"B","mrp":2850,"alt_uom":"sqft","conversion_factor":20,"track_batch_shade":true,"aliases":["wooden flooring","laminate floor","ac4 floor"]}'),
  ('tiles', 'EcoBamboo', 'Strand-Woven Bamboo Flooring Plank Box (5% GST)', '4409', 5.00, 'box',
   '{"sku_code":"FLR-BAM-ECB-STRN-14MM-096X1-NATR","tier":"C","mrp":5200,"alt_uom":"sqft","conversion_factor":16,"track_batch_shade":true,"aliases":["bamboo flooring","5% gst bamboo"]}'),

  -- 6. INTERIOR ADHESIVES, TILE CHEMICALS, SEALANTS & WOOD COATINGS
  ('glue', 'Fevicol', 'SH Synthetic Resin Wood Glue 20kg Bucket', '3506', 18.00, 'bucket',
   '{"sku_code":"ADH-WOD-FEV-SH00-20KG-BCKT1-WHTE","tier":"A","mrp":5200,"alt_uom":"kg","conversion_factor":20,"track_batch_shade":false,"aliases":["balti","fevicol sh","20kg fevicol","white glue"]}'),
  ('glue', 'Fevicol', 'Marine Waterproof D3 Wood Glue 5kg Bucket', '3506', 18.00, 'bucket',
   '{"sku_code":"ADH-WOD-FEV-MRNE-05KG-BCKT1-WHTE","tier":"A","mrp":1750,"alt_uom":"kg","conversion_factor":5,"track_batch_shade":false,"aliases":["balti","fevicol marine","5kg balti","waterproof glue"]}'),
  ('glue', 'Fevicol', 'HeatX Heatproof Contact Adhesive 1L Tin', '3506', 18.00, 'tin',
   '{"sku_code":"ADH-CNT-FEV-HETX-01LT-TIN01-AMBR","tier":"A","mrp":595,"alt_uom":"ltr","conversion_factor":1,"track_batch_shade":false,"aliases":["heatx","heatproof glue","chimney glue","contact adhesive"]}'),
  ('glue', 'Fevicol', 'ProBond PVC & Acrylic Laminate Adhesive 1kg Jar', '3506', 18.00, 'jar',
   '{"sku_code":"ADH-PVC-FEV-PROB-01KG-JAR01-WHTE","tier":"A","mrp":475,"alt_uom":"kg","conversion_factor":1,"track_batch_shade":false,"aliases":["probond","pvc glue","acrylic glue"]}'),
  ('glue', 'Roff', 'T02 NSA Type-2 Vitrified Tile Adhesive 20kg Bag (Grey)', '38245090', 18.00, 'bag',
   '{"sku_code":"ADH-TIL-ROF-T02G-20KG-BAG01-GREY","tier":"A","mrp":560,"alt_uom":"kg","conversion_factor":20,"track_batch_shade":false,"aliases":["roff t02","tile chemical","tile adhesive","vitrified adhesive"]}'),
  ('glue', 'Roff', 'T34 Epoxy Tile Grout 1kg Kit', '3506', 18.00, 'kit',
   '{"sku_code":"ADH-GRT-ROF-T34E-01KG-KIT01-IVRY","tier":"A","mrp":850,"alt_uom":"kg","conversion_factor":1,"track_batch_shade":true,"aliases":["epoxy grout","tile grout","bathroom grout"]}'),
  ('glue', 'Wacker', 'GN Neutral Cure Interior Silicone Sealant 280ml', '3214', 18.00, 'cartridge',
   '{"sku_code":"ADH-SIL-WCK-GN00-280M-CART1-CLER","tier":"A","mrp":185,"alt_uom":"ml","conversion_factor":280,"track_batch_shade":false,"aliases":["silicone","wacker gn","clear silicone","mirror silicone"]}'),
  ('glue', 'Asian Paints', 'WoodTech NC Sanding Sealer 4L Tin', '3208', 18.00, 'tin',
   '{"sku_code":"COT-SLR-ASN-NCSD-04LT-TIN01-CLER","tier":"A","mrp":1420,"alt_uom":"ltr","conversion_factor":4,"track_batch_shade":false,"aliases":["nc sealer","sanding sealer","wood sealer","polish sealer"]}'),
  ('glue', 'Asian Paints', 'WoodTech 2K Interior PU Clear Matt 4L Kit', '3208', 18.00, 'kit',
   '{"sku_code":"COT-PU2-ASN-INTM-04LT-KIT01-MATT","tier":"B","mrp":4950,"alt_uom":"ltr","conversion_factor":4,"track_batch_shade":false,"aliases":["pu polish","2k pu","woodtech pu","veneer polish"]}'),

  -- 7. EDGE BANDING, TAPES & INTERIOR SITE PROTECTION CONSUMABLES
  ('tapes', 'REHAU', 'PVC Edge Banding Tape 22x0.8mm White (50m Roll)', '3920', 18.00, 'roll',
   '{"sku_code":"EDG-PVC-REH-2208-50MT-ROLL1-WHTE","tier":"A","mrp":1250,"alt_uom":"mtr","conversion_factor":50,"track_batch_shade":false,"aliases":["pvc patti","edge patti","edge band","22mm patti"]}'),
  ('tapes', 'Abro', 'Crepe Paper Masking Tape 48mm x 25m Roll', '48114100', 18.00, 'roll',
   '{"sku_code":"TAP-MSK-ABR-48MM-25MT-ROLL1-CREM","tier":"A","mrp":165,"alt_uom":"mtr","conversion_factor":25,"track_batch_shade":false,"aliases":["abro tape","masking tape","2 inch tape"]}'),
  ('tapes', '3M', 'VHB Double-Sided Acrylic Foam Mounting Tape 18mm', '39191000', 18.00, 'roll',
   '{"sku_code":"TAP-VHB-3MC-18MM-09MT-ROLL1-GREY","tier":"A","mrp":340,"alt_uom":"mtr","conversion_factor":9,"track_batch_shade":false,"aliases":["double tape","double gum tape","vhb tape","mirror tape"]}'),
  ('tapes', 'Duradero', 'PP Honeycomb Bubble Floor Guard Sheet 6x4ft (3mm 300 GSM)', '3920', 18.00, 'sheet',
   '{"sku_code":"PRT-FLR-DUR-300G-03MM-06X04-BLUE","tier":"A","mrp":115,"alt_uom":"sqft","conversion_factor":24,"track_batch_shade":false,"aliases":["bubble sheet","floor guard","floor protection","6x4 guard"]}');
