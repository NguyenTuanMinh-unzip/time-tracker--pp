const mongoose = require("mongoose");

const timerSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        name: {
            type: String,
            required: [true, "Timer name is required"],
            trim: true,
            maxlength: [100, "Timer name cannot exceed 100 characters"],
        },
        duration: {
            type: Number,
            default: 0,
            min: [0, "Duration cannot be negative"],
        },
        status: {
            type: String,
            enum: ["running", "paused", "completed"],
            default: "paused",
        },
        startTime: {
            type: Date,
            default: null,
        },
        lastUpdated: {
            type: Date,
            default: Date.now,
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: true,
    }
);

// Index for efficient querying
timerSchema.index({ userId: 1, createdAt: -1 });
timerSchema.index({ userId: 1, status: 1 });

// Method to calculate current duration
timerSchema.methods.getCurrentDuration = function () {
    if (this.status === "running" && this.startTime) {
        const elapsed = Math.floor((Date.now() - this.startTime.getTime()) / 1000);
        return this.duration + elapsed;
    }
    return this.duration;
};

// Method to update duration before pausing
timerSchema.methods.updateDuration = function () {
    if (this.status === "running" && this.startTime) {
        const elapsed = Math.floor((Date.now() - this.startTime.getTime()) / 1000);
        this.duration += elapsed;
        this.startTime = null;
    }
    this.lastUpdated = Date.now();
};

module.exports = mongoose.model("Timer", timerSchema);
