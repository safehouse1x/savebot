const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '../../data');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

const FILES = {
    AUTOSAVE: path.join(DATA_DIR, 'autosave.json'),
    REWARDS: path.join(DATA_DIR, 'rewards.json'),
    REWARD_CHANNELS: path.join(DATA_DIR, 'reward_channels.json'),
    USER_STATS: path.join(DATA_DIR, 'user_stats.json'),
    LEADERBOARD: path.join(DATA_DIR, 'leaderboard.json')
};

// Initialize files with defaults if they don't exist
const DEFAULTS = {
    AUTOSAVE: {},
    REWARDS: { roles: [], multipliers: { image: 1, video: 1, gif: 1 } },
    REWARD_CHANNELS: [],
    USER_STATS: {},
    LEADERBOARD: {}
};

function init() {
    for (const [key, filePath] of Object.entries(FILES)) {
        if (!fs.existsSync(filePath)) {
            fs.writeFileSync(filePath, JSON.stringify(DEFAULTS[key], null, 2));
        }
    }
}

function read(type) {
    if (!FILES[type]) throw new Error(`Unknown storage type: ${type}`);
    if (!fs.existsSync(FILES[type])) return DEFAULTS[type];
    try {
        return JSON.parse(fs.readFileSync(FILES[type], 'utf8'));
    } catch (e) {
        console.error(`Error reading ${type}:`, e);
        return DEFAULTS[type];
    }
}

function write(type, data) {
    if (!FILES[type]) throw new Error(`Unknown storage type: ${type}`);
    fs.writeFileSync(FILES[type], JSON.stringify(data, null, 2));
}

init();

module.exports = {
    read,
    write,
    TYPES: {
        AUTOSAVE: 'AUTOSAVE',
        REWARDS: 'REWARDS',
        REWARD_CHANNELS: 'REWARD_CHANNELS',
        USER_STATS: 'USER_STATS',
        LEADERBOARD: 'LEADERBOARD'
    }
};
