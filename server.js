const express   = require('express');
const cors      = require('cors');
const path      = require('path');
const fs        = require('fs');
const { v4: uuidv4 } = require('uuid');
const Datastore = require('nedb-promises');

const app  = express();
const PORT = 3000;

// ── Config ────────────────────────────────────────────────────────
// Change these before deploying!
const ADMIN_HTTP_USER = 'admin';
const ADMIN_HTTP_PASS = 'admin123';

// ── Ensure dirs exist ─────────────────────────────────────────────
['./data', './public/uploads'].forEach(dir => {
  const abs = path.join(__dirname, dir);
  if (!fs.existsSync(abs)) fs.mkdirSync(abs, { recursive: true });
});

// ── DB ────────────────────────────────────────────────────────────
const db = Datastore.create({ filename: path.join(__dirname, 'data/prompts.db'), autoload: true });

// ── Middleware ────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ── HTTP Basic Auth guard for /admin/* ────────────────────────────
function requireAdminAuth(req, res, next) {
  const auth = req.headers['authorization'];
  if (auth && auth.startsWith('Basic ')) {
    const decoded = Buffer.from(auth.slice(6), 'base64').toString('utf8');
    const [user, pass] = decoded.split(':');
    if (user === ADMIN_HTTP_USER && pass === ADMIN_HTTP_PASS) {
      return next();
    }
  }
  res.set('WWW-Authenticate', 'Basic realm="Maria Admin Panel"');
  res.status(401).send('Admin access required.');
}

// ── Serve admin panel (protected) ────────────────────────────────
// Works whether admin/index.html is in public/admin/ OR root admin/ folder
app.use('/admin', requireAdminAuth, express.static(path.join(__dirname, 'public/admin')));
app.use('/admin', requireAdminAuth, express.static(path.join(__dirname, 'admin')));

// Fallback: serve admin index.html for GET /admin and /admin/
app.get(['/admin', '/admin/'], requireAdminAuth, (req, res) => {
  const locations = [
    path.join(__dirname, 'public', 'admin', 'index.html'),
    path.join(__dirname, 'admin', 'index.html'),
  ];
  for (const loc of locations) {
    if (fs.existsSync(loc)) return res.sendFile(loc);
  }
  res.status(404).send(`
    <style>body{font-family:sans-serif;background:#0a0a12;color:#eee;display:flex;align-items:center;justify-content:center;height:100vh;flex-direction:column;gap:12px}</style>
    <h2>⚠️ Admin panel file not found</h2>
    <p>Place your admin <b>index.html</b> in one of these locations:</p>
    <code style="background:#1a1a2e;padding:8px 16px;border-radius:6px">${locations[0]}</code>
    <code style="background:#1a1a2e;padding:8px 16px;border-radius:6px">${locations[1]}</code>
  `);
});

// ── Serve public user site ────────────────────────────────────────
// Works whether index.html is inside public/ OR in the root folder
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname)));

// ── Fallback: serve index.html for GET / ─────────────────────────
app.get('/', (req, res) => {
  const inPublic = path.join(__dirname, 'public', 'index.html');
  const inRoot   = path.join(__dirname, 'index.html');
  if (fs.existsSync(inPublic)) return res.sendFile(inPublic);
  if (fs.existsSync(inRoot))   return res.sendFile(inRoot);
  res.status(404).send('index.html not found. Make sure it exists in the public/ folder or root folder.');
});

// ── File upload (multer) ──────────────────────────────────────────
const multer  = require('multer');
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'public/uploads')),
  filename:    (req, file, cb) => cb(null, uuidv4() + path.extname(file.originalname)),
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /^image\/(jpeg|jpg|png|gif|webp)$/.test(file.mimetype);
    cb(ok ? null : new Error('Images only'), ok);
  },
});

// ── Seed ──────────────────────────────────────────────────────────
const SEEDS = [
  { title: 'Cinematic Rain Village', category: 'Cinematic', model: 'Flux Dev', emoji: '🌧️',
    prompt: 'Cinematic photo of a narrow village road after heavy rain, wet cobblestones reflecting golden-hour sunlight, lush green trees, wooden cart in the distance, volumetric fog, 8K ultra-realistic, shot on ARRI Alexa, f/2.8, dramatic mood',
    tags: ['cinematic', 'rain', 'village'] },
  { title: 'Luxury Black Rolls Royce Night', category: 'Cars', model: 'Midjourney v6', emoji: '🚗',
    prompt: 'Ultra realistic matte black Rolls Royce Ghost parked on a rain-slicked city street at night, neon reflections, cinematic lighting, bokeh headlights, hyperrealistic, 8K',
    tags: ['car', 'luxury', 'night'] },
  { title: 'Anime Samurai Cherry Blossom', category: 'Anime', model: 'Stable Diffusion XL', emoji: '🌸',
    prompt: 'Epic anime illustration of a lone samurai under a cherry blossom tree during a storm, pink petals swirling, detailed armor, dramatic backlight, Studio Ghibli inspired, masterpiece quality',
    tags: ['anime', 'samurai', 'japan'] },
  { title: 'Cute Baby Panda Ice Cream', category: 'Animals', model: 'DALL-E 3', emoji: '🐼',
    prompt: 'Ultra realistic cute baby panda sitting on a wooden bench in a sunny park, holding a large vanilla ice cream cone, bamboo forest blurred background, warm afternoon light, Canon 5D, 85mm, f/2.8',
    tags: ['cute', 'panda', 'animal'] },
  { title: 'Cyberpunk Neon City Street', category: 'Cinematic', model: 'Midjourney v6', emoji: '🌃',
    prompt: 'Cinematic cyberpunk street level view of a futuristic Asian megacity at night, neon signs, rain-soaked streets with reflections, lone figure with umbrella, holographic ads, volumetric lighting, 8K, Blade Runner aesthetic',
    tags: ['cyberpunk', 'neon', 'city'] },
  { title: 'Ancient Dragon Mountain Peak', category: 'Fantasy', model: 'Midjourney v6', emoji: '🐉',
    prompt: 'Epic fantasy painting of a colossal ancient dragon on a snow-capped mountain at dawn, massive wingspan, molten gold eyes, detailed scales, low clouds, rays of sunlight breaking through storm clouds, cinematic, 4K',
    tags: ['dragon', 'fantasy', 'epic'] },
  { title: 'Minimalist Japanese Tea House', category: 'Architecture', model: 'Ideogram v2', emoji: '🏯',
    prompt: 'Ultra realistic photo of a minimalist Japanese tea house interior, tatami floor, shoji paper screens diffusing soft morning light, single ikebana arrangement, engawa wooden deck, early morning mist, 4K architectural photography',
    tags: ['architecture', 'japan', 'zen'] },
  { title: 'Arctic Wolf Snowstorm', category: 'Animals', model: 'Stable Diffusion XL', emoji: '🐺',
    prompt: 'Epic wildlife photo of a massive white arctic wolf on a snowy mountain ridge in a blizzard, ice crystals in fur, piercing blue eyes, misty mountains, golden rim light, National Geographic style, 8K',
    tags: ['wolf', 'snow', 'wildlife'] },
  { title: 'Sunset Silhouette Portrait', category: 'Viral', model: 'Ideogram v2', emoji: '🌅',
    prompt: 'Breathtaking sunset silhouette of a woman on a cliff edge, arms spread, sun melting into ocean, dramatic orange and purple sky, lens flare, shot from below, golden hour, ultra high resolution',
    tags: ['sunset', 'silhouette', 'viral'] },
  { title: 'Luxury Perfume Product Shot', category: 'Product', model: 'Flux Dev', emoji: '📦',
    prompt: 'Hyper-realistic commercial product photography of a luxury perfume bottle on white marble, soft studio lighting, glass refracting rainbow light, morning dew droplets, minimalist composition, Hasselblad quality, 8K',
    tags: ['product', 'commercial', 'studio'] },
  { title: 'Baby Lion Cub Close-up', category: 'Animals', model: 'Flux Dev', emoji: '🦁',
    prompt: 'Ultra close-up portrait of an adorable baby lion cub, huge amber eyes staring at camera, golden fluffy fur, warm afternoon light, shallow depth of field, bokeh savanna grass background, National Geographic, photorealistic, 8K',
    tags: ['lion', 'cute', 'wildlife'] },
  { title: 'Renaissance AI Portrait', category: 'Realistic', model: 'Flux Dev', emoji: '🎨',
    prompt: 'Hyper-detailed Renaissance oil painting style portrait of a young woman with flowing auburn hair, Rembrandt lighting, rich velvet in deep crimson, jeweled necklace, dark oil-painted background, photorealistic face, masterpiece',
    tags: ['portrait', 'renaissance', 'classical'] },
];

async function seedIfEmpty() {
  const count = await db.count({});
  if (count > 0) return;
  for (const s of SEEDS) {
    await db.insert({
      ...s, image: null,
      copies: Math.floor(Math.random() * 5000 + 200),
      createdAt: new Date(Date.now() - Math.random() * 30 * 86400000),
    });
  }
  console.log('✅ Seeded', SEEDS.length, 'prompts');
}

// ── API: GET prompts ──────────────────────────────────────────────
app.get('/api/prompts', async (req, res) => {
  try {
    const { search = '', category = '', sort = 'new' } = req.query;
    let docs = await db.find({}).sort({ createdAt: -1 });
    if (category) docs = docs.filter(d => d.category === category);
    if (search.trim()) {
      const s = search.toLowerCase();
      docs = docs.filter(d =>
        d.title.toLowerCase().includes(s) ||
        d.prompt.toLowerCase().includes(s) ||
        (d.tags || []).some(t => t.toLowerCase().includes(s))
      );
    }
    if (sort === 'popular') docs.sort((a, b) => b.copies - a.copies);
    else                    docs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(docs);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── API: GET categories ───────────────────────────────────────────
app.get('/api/categories', async (req, res) => {
  try {
    const docs = await db.find({});
    const cats = [...new Set(docs.map(d => d.category).filter(Boolean))].sort();
    res.json(cats);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── API: POST copy ────────────────────────────────────────────────
app.post('/api/prompts/:id/copy', async (req, res) => {
  try {
    await db.update({ _id: req.params.id }, { $inc: { copies: 1 } });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── API: POST add prompt ──────────────────────────────────────────
app.post('/api/prompts', upload.single('image'), async (req, res) => {
  try {
    const { title, prompt, category, model, tags, emoji } = req.body;
    if (!title?.trim() || !prompt?.trim()) return res.status(400).json({ error: 'Title and prompt are required' });
    const doc = await db.insert({
      title: title.trim(),
      prompt: prompt.trim(),
      category: category?.trim() || 'General',
      model: model?.trim() || '',
      tags: tags ? tags.split(',').map(t => t.trim()).filter(Boolean) : [],
      emoji: emoji?.trim() || '✨',
      image: req.file ? '/uploads/' + req.file.filename : null,
      copies: 0,
      createdAt: new Date(),
    });
    res.json(doc);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── API: PUT update prompt ────────────────────────────────────────
app.put('/api/prompts/:id', upload.single('image'), async (req, res) => {
  try {
    const { title, prompt, category, model, tags, emoji } = req.body;
    if (!title?.trim() || !prompt?.trim()) return res.status(400).json({ error: 'Title and prompt are required' });
    const existing = await db.findOne({ _id: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Not found' });
    let imageVal = existing.image;
    if (req.file) {
      if (existing.image) {
        const oldPath = path.join(__dirname, 'public', existing.image);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      imageVal = '/uploads/' + req.file.filename;
    }
    await db.update({ _id: req.params.id }, {
      $set: {
        title: title.trim(), prompt: prompt.trim(),
        category: category?.trim() || 'General',
        model: model?.trim() || '',
        tags: tags ? tags.split(',').map(t => t.trim()).filter(Boolean) : [],
        emoji: emoji?.trim() || '✨',
        image: imageVal,
        updatedAt: new Date(),
      }
    });
    const updated = await db.findOne({ _id: req.params.id });
    res.json(updated);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── API: DELETE prompt ────────────────────────────────────────────
app.delete('/api/prompts/:id', async (req, res) => {
  try {
    const doc = await db.findOne({ _id: req.params.id });
    if (!doc) return res.status(404).json({ error: 'Not found' });
    if (doc.image) {
      const p = path.join(__dirname, 'public', doc.image);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    await db.remove({ _id: req.params.id }, {});
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Start ─────────────────────────────────────────────────────────
seedIfEmpty().then(() => {
  app.listen(PORT, () => {
    console.log(`🚀  Maria Prompt AI`);
    console.log(`    Public site → http://localhost:${PORT}`);
    console.log(`    Admin panel → http://localhost:${PORT}/admin`);
    console.log(`    Admin HTTP credentials: ${ADMIN_HTTP_USER} / ${ADMIN_HTTP_PASS}`);
  });
});
