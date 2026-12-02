const express = require('express');
const path = require('path');
const fs = require('fs');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const defaultData = {
    companies: {
        "kullaniciformu": {
            password: "formcraft123",
            title: "Kullanıcı Detaylı Başvuru ve Kayıt Formu",
            fields: [
                { id: 'f1', type: 'text', label: 'Adınız Soyadınız', required: true },
                { id: 'f2', type: 'email', label: 'E-posta Adresiniz', required: true },
                { id: 'f3', type: 'text', label: 'Doğum Yeriniz', required: true },
                { id: 'f4', type: 'date', label: 'Doğum Tarihiniz', required: true },
                { id: 'f5', type: 'select', label: 'Medeni Durumunuz', options: ['Bekar', 'Evli'], required: true },
                { id: 'f6', type: 'select', label: 'Öğrenim Düzeyiniz', options: ['İlköğretim', 'Lise', 'Ön Lisans', 'Lisans', 'Yüksek Lisans / Doktora'], required: true }
            ]
        }
    },
    responses: {
        "kullaniciformu": [
            {
                id: 1730000000000,
                answers: {
                    "Adınız Soyadınız": "Ahmet Yılmaz",
                    "E-posta Adresiniz": "ahmet@example.com",
                    "Doğum Yeriniz": "Ankara",
                    "Doğum Tarihiniz": "1998-05-14",
                    "Medeni Durumunuz": "Bekar",
                    "Öğrenim Düzeyiniz": "Lisans"
                },
                date: new Date().toISOString()
            }
        ]
    },
    ratings: []
};

function loadStore() {
    try {
        if (!fs.existsSync(DATA_FILE)) {
            fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2), 'utf8');
            return JSON.parse(JSON.stringify(defaultData));
        }
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        return {
            companies: parsed.companies || {},
            responses: parsed.responses || {},
            ratings: parsed.ratings || []
        };
    } catch (err) {
        console.error('Veri okuma hatası:', err);
        return JSON.parse(JSON.stringify(defaultData));
    }
}

function saveStore(store) {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
    } catch (err) {
        console.error('Veri kaydetme hatası:', err);
    }
}

let store = loadStore();

function getLocalIpAddress() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const net of interfaces[name]) {
            if (net.family === 'IPv4' && !net.internal) {
                return net.address;
            }
        }
    }
    return 'localhost';
}

app.get('/api/server-info', (req, res) => {
    const ip = getLocalIpAddress();
    res.json({
        ip,
        port: PORT,
        lanUrl: `http://${ip}:${PORT}`
    });
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.post('/api/admin/login', (req, res) => {
    let { companyId, password } = req.body;
    if (!companyId || !password) {
        return res.status(400).json({ error: 'Kullanıcı adı/Şirket ID ve şifre zorunludur!' });
    }
    if (String(password).length < 6) {
        return res.status(400).json({ error: 'Şifre en az 6 haneli olmalıdır!' });
    }
    companyId = String(companyId).trim().toLowerCase();

    const company = store.companies[companyId];
    if (!company || company.password !== password) {
        return res.status(401).json({ error: 'Geçersiz kullanıcı adı veya şifre!' });
    }
    res.json({ message: 'Giriş başarılı!', companyId });
});

app.post('/api/admin/create-form', (req, res) => {
    let { companyId, password, title } = req.body;
    if (!companyId || !password || !title) {
        return res.status(400).json({ error: 'Tüm alanlar zorunludur!' });
    }
    if (String(password).length < 6) {
        return res.status(400).json({ error: 'Şifre en az 6 haneli olmalıdır!' });
    }
    companyId = String(companyId).trim().toLowerCase();

    if (store.companies[companyId]) {
        return res.status(409).json({ error: 'Bu kullanıcı adı / Şirket ID zaten kullanımda!' });
    }

    const defaultFields = [
        { id: 'f1', type: 'text', label: 'Adınız Soyadınız', required: true },
        { id: 'f2', type: 'email', label: 'E-posta Adresiniz', required: true }
    ];

    store.companies[companyId] = { password, title: String(title).trim(), fields: defaultFields };
    if (!store.responses[companyId]) store.responses[companyId] = [];
    saveStore(store);

    res.json({ message: 'Şirket hesabı oluşturuldu!', companyId });
});

app.post('/api/admin/update-fields/:companyId', (req, res) => {
    let { companyId } = req.params;
    companyId = String(companyId).trim().toLowerCase();
    const { fields, title } = req.body;

    if (!store.companies[companyId]) {
        return res.status(404).json({ error: 'Şirket bulunamadı!' });
    }
    if (title) store.companies[companyId].title = String(title).trim();
    if (fields && Array.isArray(fields)) store.companies[companyId].fields = fields;
    saveStore(store);

    res.json({ message: 'Form yapısı başarıyla güncellendi!' });
});

app.get('/api/admin/dashboard/:companyId', (req, res) => {
    let { companyId } = req.params;
    companyId = String(companyId).trim().toLowerCase();
    const company = store.companies[companyId];

    if (!company) {
        return res.status(404).json({ error: 'Şirket bulunamadı!' });
    }
    const responses = store.responses[companyId] || [];
    res.json({ title: company.title, fields: company.fields, total: responses.length, responses });
});

app.get('/api/forms/:formId', (req, res) => {
    let { formId } = req.params;
    formId = String(formId).trim().toLowerCase();
    const company = store.companies[formId];

    if (!company) {
        return res.status(404).json({ error: 'Böyle bir form bulunamadı!' });
    }
    res.json({ title: company.title, fields: company.fields });
});

app.post('/api/responses/:formId', (req, res) => {
    let { formId } = req.params;
    formId = String(formId).trim().toLowerCase();
    const { answers } = req.body;

    if (!store.companies[formId]) {
        return res.status(404).json({ error: 'Form bulunamadı!' });
    }
    if (!store.responses[formId]) store.responses[formId] = [];
    store.responses[formId].push({ id: Date.now(), answers: answers || {}, date: new Date().toISOString() });
    saveStore(store);

    res.json({ message: 'Form yanıtı başarıyla kaydedildi!' });
});

app.post('/api/platform-rating', (req, res) => {
    const { rating, feedback } = req.body;
    store.ratings.push({ id: Date.now(), rating, feedback, date: new Date().toISOString() });
    saveStore(store);
    res.json({ message: 'Değerlendirmeniz kaydedildi!' });
});

app.listen(PORT, '0.0.0.0', () => {
    const ip = getLocalIpAddress();
    console.log(`SaaS Sunucusu aktif: http://localhost:${PORT}`);
    console.log(`Yerel ag adresi: http://${ip}:${PORT}`);
});