// ----------------------------------------------------
// Symphony - Premium Music Player Core Controller
// ----------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const song = document.getElementById('song');
    const progress = document.getElementById('progress');
    const progressFill = document.getElementById('progress-fill');
    const ctrlIcon = document.getElementById('ctrlIcon');
    const playPauseBtn = document.getElementById('play-pause-btn');
    const currentTimeTxt = document.getElementById('current-time');
    const totalDurationTxt = document.getElementById('total-duration');
    const playerCard = document.querySelector('.music-player');
    
    // Volume Control Elements
    const volumeSlider = document.getElementById('volume-slider');
    const volumeFill = document.getElementById('volume-fill');
    const volumeMuteBtn = document.getElementById('volume-mute-btn');
    const volumeIcon = document.getElementById('volume-icon');

    // Utility & Secondary Buttons
    const shuffleBtn = document.getElementById('shuffle-btn');
    const repeatBtn = document.getElementById('repeat-btn');
    const prevBtn = document.getElementById('prev-btn');
    const nextBtn = document.getElementById('next-btn');

    // State Variables
    let isMuted = false;
    let previousVolume = 0.8;
    let isDraggingProgress = false;
    let isShuffleActive = false;
    let isRepeatActive = false;

    // Web Audio API & Protocol State Variables
    const isLocalFile = window.location.protocol === 'file:';
    let audioCtx = null;
    let analyser = null;
    let sourceNode = null;
    let animationId = null;

    // Helper: Format Time in MM:SS
    function formatTime(seconds) {
        if (isNaN(seconds)) return '0:00';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }

    // Initialize Web Audio Analyzer (Skipped on local file:// protocol to avoid browser CORS blocks)
    function initVisualizer() {
        if (isLocalFile) return; 
        if (audioCtx) return; // Already initialized
        try {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            audioCtx = new AudioContextClass();
            
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 64; // Gives 32 frequency bins, ideal for our 12 bars
            
            sourceNode = audioCtx.createMediaElementSource(song);
            sourceNode.connect(analyser);
            analyser.connect(audioCtx.destination);
        } catch (e) {
            console.error("Web Audio API not supported or failed to initialize:", e);
        }
    }

    // Dynamic Bass-driven Visualizer Render Loop (Dual-Mode)
    function renderVisualizer() {
        if (isLocalFile) {
            // High-Fidelity Bass Beat Simulation for local file:// double-click opening!
            // Operates in real-time, matching the song's BPM (~125 BPM)
            function drawSimulation() {
                if (song.paused) {
                    if (animationId) {
                        cancelAnimationFrame(animationId);
                        animationId = null;
                    }
                    resetVisualizerBars();
                    return;
                }

                animationId = requestAnimationFrame(drawSimulation);

                const t = Date.now() / 1000;
                // Despacito tempo is ~125 BPM (Beats Per Minute)
                // 125 BPM = 1 beat every 0.48 seconds (480ms)
                const beatInterval = 0.48;
                const timeInBeat = song.currentTime % beatInterval;
                // Exponential decay creates a sharp "kick drum" bass impact and a smooth decay!
                const beatStrength = Math.exp(-timeInBeat * 6.5); 

                for (let i = 0; i < 12; i++) {
                    const minHeight = 4;
                    const maxHeight = 28;
                    let height = minHeight;

                    if (i < 4) {
                        // Heavy sub-bass pumping on beats (Bars 1-4)
                        const randomJitter = (Math.sin(t * 35 + i) + 1) * 1.5;
                        height += (beatStrength * 20) + randomJitter;
                    } else if (i < 8) {
                        // Mid-bass punch (Bars 5-8)
                        const randomJitter = (Math.cos(t * 45 - i) + 1) * 2.0;
                        height += (beatStrength * 13) + randomJitter;
                    } else {
                        // Vocals & Melody waves (Bars 9-12)
                        // Bounces to a natural composite wave representing mid/high frequencies
                        const wave = (Math.sin(t * 8 + i) * 0.4 + Math.cos(t * 16 - i) * 0.35 + 0.5);
                        height += wave * 16 + (Math.random() * 1.5);
                    }

                    if (height > maxHeight) height = maxHeight;

                    const bar = document.querySelector(`.bar-${i + 1}`);
                    if (bar) {
                        bar.style.height = `${height}px`;
                    }
                }
            }

            if (!animationId) {
                drawSimulation();
            }
            return;
        }

        // Real Web Audio API Frequency Analyzer for HTTP Server environments
        if (!analyser) return;

        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        function draw() {
            if (song.paused) {
                if (animationId) {
                    cancelAnimationFrame(animationId);
                    animationId = null;
                }
                resetVisualizerBars();
                return;
            }

            animationId = requestAnimationFrame(draw);
            analyser.getByteFrequencyData(dataArray);

            // React beautifully to the song's bass!
            // First 12 bins map to sub-bass, mid-bass, and low-mid frequencies
            for (let i = 0; i < 12; i++) {
                let binIndex = i;
                if (i < 4) {
                    binIndex = i; // Bins 0, 1, 2, 3 (Heavy Sub-bass & Bass)
                } else if (i < 8) {
                    binIndex = Math.floor((i - 4) * 0.75) + 1; // Heavy bass overlap to bounce the middle bars
                } else {
                    binIndex = Math.floor((i - 8) * 1.5) + 3; // Bins 3, 4, 6 (Bass-to-vocals transition)
                }

                const rawValue = dataArray[binIndex] || 0;

                // Boost low bass frequencies to make the visual effect very energetic
                let boost = 1.0;
                if (binIndex <= 2) {
                    boost = 1.35; // Sub-bass boost
                } else if (binIndex <= 4) {
                    boost = 1.15; // Punchy kick bass boost
                } else {
                    boost = 0.85;
                }

                const value = rawValue * boost;

                const minHeight = 4;
                const maxHeight = 28;
                let height = minHeight + (value / 255) * (maxHeight - minHeight);
                if (height > maxHeight) height = maxHeight;

                const bar = document.querySelector(`.bar-${i + 1}`);
                if (bar) {
                    bar.style.height = `${height}px`;
                }
            }
        }

        if (!animationId) {
            draw();
        }
    }

    // Reset visualizer bars back to initial state
    function resetVisualizerBars() {
        for (let i = 0; i < 12; i++) {
            const bar = document.querySelector(`.bar-${i + 1}`);
            if (bar) {
                bar.style.height = '4px';
            }
        }
    }

    // Set Up Audio Initial State
    song.volume = previousVolume;
    updateVolumeUI(previousVolume * 100);

    // Metadata & Duration Initial Sync
    function initSongMetadata() {
        if (song.duration) {
            progress.max = Math.floor(song.duration);
            totalDurationTxt.textContent = formatTime(song.duration);
        }
    }

    song.onloadedmetadata = initSongMetadata;
    song.ondurationchange = initSongMetadata;
    
    // If the browser already has metadata loaded
    if (song.readyState >= 1) {
        initSongMetadata();
    }

    // Time Update & Progression Sync
    song.addEventListener('timeupdate', () => {
        if (!isDraggingProgress) {
            progress.value = Math.floor(song.currentTime);
            syncProgressBarFill();
            currentTimeTxt.textContent = formatTime(song.currentTime);
        }
    });

    // Sync HTML5 Progress Slider Fill Visuals
    function syncProgressBarFill() {
        const val = progress.value;
        const max = progress.max || 100;
        const pct = (val / max) * 100;
        progressFill.style.width = `${pct}%`;
    }

    // Interactive Seeking Logic
    progress.addEventListener('input', () => {
        isDraggingProgress = true;
        currentTimeTxt.textContent = formatTime(progress.value);
        syncProgressBarFill();
    });

    progress.addEventListener('change', () => {
        song.currentTime = progress.value;
        isDraggingProgress = false;
        
        if (playerCard.classList.contains('playing')) {
            song.play().catch(err => console.log("Playback error: ", err));
        }
    });

    // Unified Play & Pause Handler
    function togglePlay() {
        if (song.paused) {
            // Initialize and resume AudioContext on user interaction
            initVisualizer();
            if (audioCtx && audioCtx.state === 'suspended') {
                audioCtx.resume();
            }

            song.play()
                .then(() => {
                    playerCard.classList.add('playing');
                    ctrlIcon.classList.remove('fa-play');
                    ctrlIcon.classList.add('fa-pause');
                    renderVisualizer(); // Begin dynamic analyzer drawing
                })
                .catch(error => {
                    console.error("Playback failed: ", error);
                });
        } else {
            song.pause();
            playerCard.classList.remove('playing');
            ctrlIcon.classList.remove('fa-pause');
            ctrlIcon.classList.add('fa-play');
            resetVisualizerBars();
        }
    }

    playPauseBtn.addEventListener('click', togglePlay);

    // When Audio Track Ends
    song.addEventListener('ended', () => {
        if (isRepeatActive) {
            song.currentTime = 0;
            song.play()
                .then(() => {
                    renderVisualizer();
                })
                .catch(err => console.log(err));
        } else {
            song.currentTime = 0;
            progress.value = 0;
            syncProgressBarFill();
            playerCard.classList.remove('playing');
            ctrlIcon.classList.remove('fa-pause');
            ctrlIcon.classList.add('fa-play');
            currentTimeTxt.textContent = "0:00";
            resetVisualizerBars();
        }
    });

    // Volume Slider Drag Handler
    volumeSlider.addEventListener('input', () => {
        const volVal = volumeSlider.value;
        const targetVol = volVal / 100;
        song.volume = targetVol;
        previousVolume = targetVol;
        
        if (volVal == 0) {
            isMuted = true;
            updateVolumeIcon(0);
        } else {
            isMuted = false;
            updateVolumeIcon(volVal);
        }
        volumeFill.style.width = `${volVal}%`;
    });

    // Volume Icon Update Helper
    function updateVolumeIcon(value) {
        volumeIcon.className = 'fa-solid';
        if (value == 0 || isMuted) {
            volumeIcon.classList.add('fa-volume-xmark');
        } else if (value < 40) {
            volumeIcon.classList.add('fa-volume-off');
        } else if (value < 75) {
            volumeIcon.classList.add('fa-volume-low');
        } else {
            volumeIcon.classList.add('fa-volume-high');
        }
    }

    function updateVolumeUI(percentage) {
        volumeSlider.value = percentage;
        volumeFill.style.width = `${percentage}%`;
        updateVolumeIcon(percentage);
    }

    // Volume Mute Button Toggle
    volumeMuteBtn.addEventListener('click', () => {
        if (isMuted) {
            // Unmute
            isMuted = false;
            song.volume = previousVolume;
            updateVolumeUI(previousVolume * 100);
        } else {
            // Mute
            isMuted = true;
            song.volume = 0;
            updateVolumeUI(0);
        }
    });

    // Secondary controls click visual triggers
    shuffleBtn.addEventListener('click', () => {
        isShuffleActive = !isShuffleActive;
        shuffleBtn.classList.toggle('active', isShuffleActive);
        
        // Premium feedback sound/vibration or console trace
        showNotification(isShuffleActive ? "Shuffle play enabled" : "Shuffle play disabled");
    });

    repeatBtn.addEventListener('click', () => {
        isRepeatActive = !isRepeatActive;
        repeatBtn.classList.toggle('active', isRepeatActive);
        
        showNotification(isRepeatActive ? "Repeat current track enabled" : "Repeat current track disabled");
    });

    // Previous Button Rewind / Restart
    prevBtn.addEventListener('click', () => {
        // Simple rewind behavior: if track is more than 3s in, restart track. Otherwise mock previous event.
        if (song.currentTime > 3) {
            song.currentTime = 0;
            progress.value = 0;
            syncProgressBarFill();
            currentTimeTxt.textContent = "0:00";
            showNotification("Restarting track");
        } else {
            song.currentTime = 0;
            progress.value = 0;
            syncProgressBarFill();
            currentTimeTxt.textContent = "0:00";
            showNotification("Rewound to beginning");
        }
    });

    // Next Button behavior mockup
    nextBtn.addEventListener('click', () => {
        // Fast forward 10 seconds or reset
        song.currentTime = Math.min(song.duration, song.currentTime + 10);
        showNotification("Skipped 10s forward");
    });

    // Simple floating snackbar/notification for dynamic feel
    function showNotification(message) {
        let snack = document.querySelector('.player-snackbar');
        if (!snack) {
            snack = document.createElement('div');
            snack.className = 'player-snackbar';
            document.body.appendChild(snack);
            
            // Fast CSS inject for notifications
            const style = document.createElement('style');
            style.innerHTML = `
                .player-snackbar {
                    position: absolute;
                    bottom: 25px;
                    background: rgba(138, 43, 226, 0.95);
                    color: #fff;
                    padding: 10px 20px;
                    border-radius: 20px;
                    font-size: 13px;
                    font-weight: 500;
                    letter-spacing: 0.5px;
                    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.4);
                    pointer-events: none;
                    opacity: 0;
                    transform: translateY(15px);
                    transition: opacity 0.3s, transform 0.3s;
                    z-index: 100;
                }
                .player-snackbar.show {
                    opacity: 1;
                    transform: translateY(0);
                }
            `;
            document.head.appendChild(style);
        }
        snack.textContent = message;
        snack.classList.add('show');
        
        // Auto-dismiss
        clearTimeout(snack.timeoutId);
        snack.timeoutId = setTimeout(() => {
            snack.classList.remove('show');
        }, 2200);
    }
});
