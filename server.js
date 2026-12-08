
require("dotenv").config();

const express = require("express");
const path = require("path");
const session = require("express-session");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const MongoStore = require("connect-mongo").default;

const connectDB = require("./config/db.js");
const qrRoutes = require("./routes/qrRoutes.js");
const imageRoutes = require("./routes/imageRoutes.js");

const app = express();
const PORT = process.env.PORT || 3000;

const isProduction = process.env.NODE_ENV === "production";

app.set("trust proxy", 1);

app.use(express.json());

// Connect to MongoDB before handling requests
app.use(async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (error) {
        console.error("Database unavailable:", error.message);
        res.status(503).send("Database temporarily unavailable.");
    }
});

// Share the existing Mongoose MongoDB connection
const mongoClientPromise = connectDB().then(() => {
    return mongoose.connection.getClient();
});

const sessionStore = MongoStore.create({
    clientPromise: mongoClientPromise,
    dbName: "junjie-mern",
    collectionName: "sessions",
    ttl: 365 * 24 * 60 * 60
});

// Browser sessions stored in MongoDB
app.use(
    session({
        name: "connect.sid",
        secret: process.env.SESSION_SECRET ||
            "local-development-secret-change-this",
        resave: false,
        saveUninitialized: false,
        rolling: true,
        store: sessionStore,
        cookie: {
            maxAge: 365 * 24 * 60 * 60 * 1000,
            httpOnly: true,
            secure: isProduction,
            sameSite: "lax"
        }
    })
);

// Check QR login

// Browser page login check
function requireLogin(req, res, next) {
    if (!req.session.user) {
        return res.redirect("/");
    }

    next();
}

// API login check
function requireApiLogin(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first"
        });
    }

    next();
}


// Check administrator privileges
function requireAdmin(req, res, next) {
    if (!req.session.isAdmin) {
        return res.status(403).json({
            message: "Administrator access required."
        });
    }

    next();
}

// QR authentication routes
app.use("/api", qrRoutes);

// =====================================
// ADMIN AUTHENTICATION
// =====================================

// Check current administrator status
app.get("/api/admin/status", (req, res) => {
    res.json({
        isAdmin: Boolean(req.session.isAdmin)
    });
});

// Administrator login
app.post("/api/admin/login", requireApiLogin, async (req, res) => {
    try {
        const { username, password } = req.body || {};

        const adminUsername = process.env.ADMIN_USERNAME;
        const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH;

        if (!adminUsername || !adminPasswordHash) {
            return res.status(503).json({
                message: "Administrator credentials are not configured."
            });
        }

        if (
            typeof username !== "string" ||
            typeof password !== "string" ||
            username.trim() !== adminUsername
        ) {
            return res.status(401).json({
                message: "Invalid username or password."
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            adminPasswordHash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                message: "Invalid username or password."
            });
        }

        // Regenerate the session to help prevent session fixation.
        // Preserve the existing QR visitor login.
        const visitorUser = req.session.user;
        const loginRequest = req.session.loginRequest;

        req.session.regenerate((error) => {
            if (error) {
                console.error("Session regeneration failed:", error);

                return res.status(500).json({
                    message: "Administrator login failed."
                });
            }

            req.session.user = visitorUser;
            req.session.isAdmin = true;

            if (loginRequest) {
                req.session.loginRequest = loginRequest;
            }

            req.session.save((saveError) => {
                if (saveError) {
                    console.error("Session save failed:", saveError);

                    return res.status(500).json({
                        message: "Could not save administrator session."
                    });
                }

                res.json({
                    success: true,
                    isAdmin: true,
                    message: "Administrator login successful."
                });
            });
        });

    } catch (error) {
        console.error("Admin login error:", error);

        res.status(500).json({
            message: "Administrator login failed."
        });
    }
});

// Administrator logout.
// Keep the QR visitor session active.
app.post("/api/admin/logout", requireApiLogin, (req, res) => {
    req.session.isAdmin = false;

    req.session.save((error) => {
        if (error) {
            console.error("Admin logout error:", error);

            return res.status(500).json({
                message: "Administrator logout failed."
            });
        }

        res.json({
            success: true,
            isAdmin: false,
            message: "Returned to Visitor Mode."
        });
    });
});

// =====================================
// IMAGE ACCESS CONTROL
// =====================================

// Visitors can view images.
// Only administrators can add, edit, or delete.
app.use(
    "/api/images",
requireApiLogin,
    (req, res, next) => {
        if (req.method === "GET") {
            return next();
        }

        return requireAdmin(req, res, next);
    },
    imageRoutes
);

// =====================================
// DASHBOARD
// =====================================

app.get("/dashboard", requireLogin, (req, res) => {
    res.set({
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "Pragma": "no-cache",
        "Expires": "0"
    });

    res.sendFile(
        path.join(__dirname, "views", "dashboard.html")
    );
});

// Prevent direct dashboard HTML access
app.get("/dashboard.html", (req, res) => {
    res.redirect("/dashboard");
});

// Full logout of the current device
app.get("/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).send("Logout failed");
        }

        res.clearCookie("connect.sid", {
            path: "/",
            httpOnly: true,
            secure: isProduction,
            sameSite: "lax"
        });

        res.set({
            "Cache-Control": "no-store, no-cache, must-revalidate, private"
        });

        res.redirect("/");
    });
});

// Public files (index.html, JavaScript, CSS, etc.)
app.use(express.static(path.join(__dirname, "public")));

// Local development server
if (require.main === module) {
    connectDB()
        .then(() => {
            app.listen(PORT, "0.0.0.0", () => {
                console.log("--------------------------------");
                console.log("QR LOGIN SERVER STARTED");
                console.log("--------------------------------");
                console.log(`Local: http://localhost:${PORT}`);
                console.log(`LAN: http://192.168.20.100:${PORT}`);
                console.log("--------------------------------");
            });
        })
        .catch((error) => {
            console.error("Server startup failed:", error.message);
            process.exitCode = 1;
        });
}

// Vercel will import this Express application
module.exports = app;
