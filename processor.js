const fs = require('fs');
const path = require('path');
const axios = require('axios');
const sharp = require('sharp');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path;
const archiver = require('archiver');

ffmpeg.setFfmpegPath(ffmpegPath);

const TEMP_DIR = path.join(__dirname, '../../temp');
if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

async function downloadFile(url, filepath) {
    const writer = fs.createWriteStream(filepath);
    const response = await axios({
        url,
        method: 'GET',
        responseType: 'stream'
    });
    response.data.pipe(writer);
    return new Promise((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
    });
}

async function processImage(inputPath, outputPath) {
    await sharp(inputPath)
        .toFormat('jpeg')
        .toFile(outputPath);
    return outputPath;
}

async function processVideo(inputPath, outputPath) {
    return new Promise((resolve, reject) => {
        ffmpeg(inputPath)
            .output(outputPath)
            .on('end', () => resolve(outputPath))
            .on('error', reject)
            .run();
    });
}

async function splitVideo(inputPath, outputPrefix, maxSizeBytes = 7.5 * 1024 * 1024) {
    // This is a simplified split. Precise splitting by size is complex in ffmpeg without re-encoding multiple times.
    // A robust approach is to segment by time, but we don't know the bitrate perfectly.
    // For this implementation, we will try to segment by time (e.g. 30s chunks) if file is too big, 
    // or just let the user know. 
    // BETTER APPROACH for "Split without losing quality": Segment muxer.

    return new Promise((resolve, reject) => {
        const outputPattern = `${outputPrefix}_%03d.mp4`;
        ffmpeg(inputPath)
            .outputOptions([
                '-c copy',
                '-map 0',
                '-f segment',
                '-segment_time 60', // Split every 60 seconds as a heuristic
                '-reset_timestamps 1'
            ])
            .output(outputPattern)
            .on('end', () => {
                // Find generated files
                const dir = path.dirname(outputPattern);
                const name = path.basename(outputPattern).replace('_%03d.mp4', '');
                const files = fs.readdirSync(dir)
                    .filter(f => f.startsWith(name) && f.endsWith('.mp4'))
                    .map(f => path.join(dir, f));
                resolve(files);
            })
            .on('error', reject)
            .run();
    });
}

async function createZip(files, zipPath) {
    return new Promise((resolve, reject) => {
        const output = fs.createWriteStream(zipPath);
        const archive = archiver('zip', { zlib: { level: 9 } });

        output.on('close', () => resolve(zipPath));
        archive.on('error', reject);

        archive.pipe(output);
        files.forEach(file => {
            archive.file(file.path, { name: file.name });
        });
        archive.finalize();
    });
}

module.exports = {
    downloadFile,
    processImage,
    processVideo,
    splitVideo,
    createZip,
    TEMP_DIR
};
