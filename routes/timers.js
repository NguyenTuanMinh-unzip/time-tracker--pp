const express = require("express");
const { body, validationResult } = require("express-validator");
const Timer = require("../models/Timer");
const auth = require("../middleware/auth");

const router = express.Router();

// All routes require authentication
router.use(auth);

// Get all timers for current user
router.get("/", async (req, res) => {
    try {
        const timers = await Timer.find({ userId: req.userId }).sort({ createdAt: -1 });

        // Calculate current duration for running timers
        const timersWithDuration = timers.map((timer) => {
            const timerObj = timer.toObject();
            timerObj.currentDuration = timer.getCurrentDuration();
            return timerObj;
        });

        res.json(timersWithDuration);
    } catch (error) {
        console.error("Get timers error:", error);
        res.status(500).json({ error: "Error fetching timers" });
    }
});

// Get timer statistics
router.get("/stats", async (req, res) => {
    try {
        const timers = await Timer.find({ userId: req.userId });

        let totalDuration = 0;
        let activeCount = 0;
        let completedCount = 0;

        timers.forEach((timer) => {
            const duration = timer.getCurrentDuration();
            totalDuration += duration;

            if (timer.status === "running") activeCount++;
            if (timer.status === "completed") completedCount++;
        });

        // Get today's timers
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const todayTimers = await Timer.find({
            userId: req.userId,
            createdAt: { $gte: today },
        });

        let todayDuration = 0;
        todayTimers.forEach((timer) => {
            todayDuration += timer.getCurrentDuration();
        });

        // Get this week's data for chart
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);

        const weekTimers = await Timer.find({
            userId: req.userId,
            createdAt: { $gte: weekAgo },
        });

        const dailyStats = {};
        for (let i = 6; i >= 0; i--) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const dateStr = date.toISOString().split("T")[0];
            dailyStats[dateStr] = 0;
        }

        weekTimers.forEach((timer) => {
            const dateStr = timer.createdAt.toISOString().split("T")[0];
            if (dailyStats.hasOwnProperty(dateStr)) {
                dailyStats[dateStr] += timer.getCurrentDuration();
            }
        });

        const chartData = Object.keys(dailyStats).map((date) => ({
            date,
            duration: Math.floor(dailyStats[date] / 60), // Convert to minutes
        }));

        res.json({
            totalTimers: timers.length,
            activeTimers: activeCount,
            completedTimers: completedCount,
            totalDuration,
            todayDuration,
            chartData,
        });
    } catch (error) {
        console.error("Get stats error:", error);
        res.status(500).json({ error: "Error fetching statistics" });
    }
});

// Create new timer
router.post("/", [body("name").trim().isLength({ min: 1, max: 100 })], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { name } = req.body;

        const timer = new Timer({
            userId: req.userId,
            name,
            duration: 0,
            status: "paused",
        });

        await timer.save();
        res.status(201).json(timer);
    } catch (error) {
        console.error("Create timer error:", error);
        res.status(500).json({ error: "Error creating timer" });
    }
});

// Update timer
router.put("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { name, status, duration } = req.body;

        const timer = await Timer.findOne({ _id: id, userId: req.userId });

        if (!timer) {
            return res.status(404).json({ error: "Timer not found" });
        }

        // Update name if provided
        if (name !== undefined) {
            timer.name = name;
        }

        // Handle status changes
        if (status !== undefined) {
            if (status === "running" && timer.status !== "running") {
                // Starting or resuming timer
                timer.startTime = new Date();
                timer.status = "running";
            } else if (status === "paused" && timer.status === "running") {
                // Pausing timer
                timer.updateDuration();
                timer.status = "paused";
            } else if (status === "completed") {
                // Completing timer
                if (timer.status === "running") {
                    timer.updateDuration();
                }
                timer.status = "completed";
            } else {
                timer.status = status;
            }
        }

        // Manual duration update
        if (duration !== undefined) {
            timer.duration = duration;
        }

        timer.lastUpdated = Date.now();
        await timer.save();

        const timerObj = timer.toObject();
        timerObj.currentDuration = timer.getCurrentDuration();

        res.json(timerObj);
    } catch (error) {
        console.error("Update timer error:", error);
        res.status(500).json({ error: "Error updating timer" });
    }
});

// Delete timer
router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        const timer = await Timer.findOneAndDelete({ _id: id, userId: req.userId });

        if (!timer) {
            return res.status(404).json({ error: "Timer not found" });
        }

        res.json({ message: "Timer deleted successfully", id });
    } catch (error) {
        console.error("Delete timer error:", error);
        res.status(500).json({ error: "Error deleting timer" });
    }
});

module.exports = router;
