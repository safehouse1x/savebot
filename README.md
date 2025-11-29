# Discord Image Saver Bot

A powerful Discord bot to save media, manage rewards, and display leaderboards.

## Features
- **Backup**: Save images, videos, and GIFs from channels. Auto-converts images to JPG and videos to MP4. Splits large videos and zips everything.
- **Autosave**: Schedule automatic backups by time (e.g., every hour) or count (e.g., every 50 uploads).
- **Rewards**: Track user uploads and assign roles based on points. Supports multipliers for different media types.
- **Leaderboard**: Live-updating leaderboards for top uploaders (Global or Channel-specific).

## Setup

1.  **Install Node.js**: Ensure Node.js (LTS) is installed.
2.  **Install Dependencies**:
    ```bash
    npm install
    ```
3.  **Configure Environment**:
    -   Open `.env` file.
    -   Ensure `TOKEN` and `CLIENT_ID` are set.
    -   (Optional) Set `GUILD_ID` for faster command updates during dev.
4.  **Deploy Commands**:
    ```bash
    node src/deploy-commands.js
    ```
5.  **Run Bot**:
    ```bash
    node src/index.js
    ```

## Commands

### Backup
-   `/save source:#channel destination:#logs [limit:100]`
-   `/autosave set time source:#src destination:#dest minutes:60`
-   `/autosave set count source:#src destination:#dest count:50`
-   `/autosave off source:#src`

### Rewards
-   `/reward setup #channel`
-   `/reward set @Role 100`
-   `/reward multiplier video 2.0`
-   `/reward scan #channel`
-   `/reward list`

### Leaderboard
-   `/leaderboard deploy #channel scope:global`

### Help
-   `/help`
