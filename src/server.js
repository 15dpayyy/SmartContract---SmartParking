const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());

// Path file membership.json (BETUL)
const MEMBERS_FILE = path.join(__dirname, "membership.json");

// Helper: Load data membership
function loadMembership() {
    const data = fs.readFileSync(MEMBERS_FILE, "utf8");
    return JSON.parse(data);
}
// GET /members → return JSON
app.get("/members", (req, res) => {
    try {
        const membership = loadMembership();
        res.json(membership);
    } catch (e) {
        res.status(500).json({ error: "Failed to load membership data" });
    }
});


// GET /members
// HTML VIEW: /members-view
app.get("/members-view", (req, res) => {
    try {
        const membership = loadMembership();

        let tableRows = membership.map(m => `
            <tr>
                <td>${m.no}</td>
                <td>${m.wallet_address}</td>
                <td>${m.nama_member}</td>
                <td>${m.plat}</td>
                <td>${m.merk_mobil}</td>
            </tr>
        `).join("");

        const html = `
            <html>
            <head>
                <title>Daftar Membership</title>
                <style>
                    body {
                        font-family: Arial, sans-serif;
                        padding: 20px;
                        background: #f2f2f2;
                        
                    }
                    h2 {
                        margin-bottom: 20px;
                    }
                    table {
                        width: 100%;
                        border-collapse: collapse;
                        background: white;
                    }
                    th, td {
                        padding: 10px;
                        border: 1px solid #ccc;
                    }
                    th {
                        background: #e5e5e5;
                    }
                </style>
            </head>
            <body>
                <h2>Daftar Membership</h2>
                <table>
                    <thead>
                        <tr>
                            <th>No</th>
                            <th>Wallet Address</th>
                            <th>Nama</th>
                            <th>Plat</th>
                            <th>Merk Mobil</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${tableRows}
                    </tbody>
                </table>
            </body>
            </html>
        `;

        res.send(html);

    } catch (e) {
        console.error("View error:", e);
        res.status(500).send("<h1>Error loading membership view</h1>");
    }
});

// POST /add-member
app.post("/add-member", (req, res) => {
    try {
        const membership = loadMembership();

        const newMember = {
            no: membership.length + 1,
            wallet_address: req.body.wallet_address,
            nama_member: req.body.nama_member,
            plat: req.body.plat,
            merk_mobil: req.body.merk_mobil
        };

        membership.push(newMember);

        fs.writeFileSync(MEMBERS_FILE, JSON.stringify(membership, null, 2));

        res.json({ success: true, new_member: newMember });

    } catch (e) {
        console.error("Add member error:", e);a
        res.status(500).json({ error: "Failed to save new member" });
    }
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Membership server running on port ${PORT}`));
