// Declare global types for external libraries
declare const THREE: any;
declare const Meyda: any;

class AdvancedAudioAnalyzer {
    private audioContext: AudioContext | null = null;
    private audioBuffer: AudioBuffer | null = null;
    private source: AudioBufferSourceNode | null = null;
    private analyser: AnalyserNode | null = null;
    private meydaAnalyzer: any = null;
    private animationId: number | null = null;
    private currentFile: File | null = null;
    private visualizationStyle: 'bars' | 'wave' | 'circle' = 'bars';
    private colorScheme: number = 0;
    private currentFeatures: any = null;
    
    // Three.js variables
    private scene: any = null;
    private camera: any = null;
    private renderer: any = null;
    private spectrogramMesh: any = null;
    private autoRotate: boolean = false;
    
    // DOM elements
    private uploadArea!: HTMLElement;
    private fileInput!: HTMLInputElement;
    private loadingOverlay!: HTMLElement;
    private loadingStatus!: HTMLElement;
    private errorMessage!: HTMLElement;
    private audioElement!: HTMLAudioElement;
    private audioPlayerContainer!: HTMLElement;
    private realtimeCanvas!: HTMLCanvasElement;
    private realtimeCtx!: CanvasRenderingContext2D;
    private waveformCanvas!: HTMLCanvasElement;
    private waveformCtx!: CanvasRenderingContext2D;
    private chromaCanvas!: HTMLCanvasElement;
    private chromaCtx!: CanvasRenderingContext2D;

    constructor() {
        this.initializeElements();
        this.setupEventListeners();
    }

    private initializeElements(): void {
        this.uploadArea = document.getElementById('uploadArea')!;
        this.fileInput = document.getElementById('fileInput') as HTMLInputElement;
        this.loadingOverlay = document.getElementById('loadingOverlay')!;
        this.loadingStatus = document.getElementById('loadingStatus')!;
        this.errorMessage = document.getElementById('errorMessage')!;
        this.audioElement = document.getElementById('audioElement') as HTMLAudioElement;
        this.audioPlayerContainer = document.getElementById('audioPlayerContainer')!;
        this.realtimeCanvas = document.getElementById('realtimeCanvas') as HTMLCanvasElement;
        this.realtimeCtx = this.realtimeCanvas?.getContext('2d')!;
        this.waveformCanvas = document.getElementById('waveformCanvas') as HTMLCanvasElement;
        this.waveformCtx = this.waveformCanvas?.getContext('2d')!;
        this.chromaCanvas = document.getElementById('chromaCanvas') as HTMLCanvasElement;
        this.chromaCtx = this.chromaCanvas?.getContext('2d')!;
    }

    private setupEventListeners(): void {
        // File upload
        this.uploadArea.addEventListener('click', () => this.fileInput.click());
        this.fileInput.addEventListener('change', (e) => {
            const target = e.target as HTMLInputElement;
            if (target.files?.[0]) {
                this.handleFile(target.files[0]);
            }
        });

        // Drag and drop
        this.uploadArea.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.uploadArea.classList.add('dragging');
        });

        this.uploadArea.addEventListener('dragleave', () => {
            this.uploadArea.classList.remove('dragging');
        });

        this.uploadArea.addEventListener('drop', (e) => {
            e.preventDefault();
            this.uploadArea.classList.remove('dragging');
            const files = (e as DragEvent).dataTransfer?.files;
            if (files?.[0]) {
                this.handleFile(files[0]);
            }
        });

        // Realtime controls
        document.getElementById('playRealtimeBtn')?.addEventListener('click', () => this.startRealtimeAnalysis());
        document.getElementById('pauseRealtimeBtn')?.addEventListener('click', () => this.stopRealtimeAnalysis());
        document.getElementById('toggleVisualizationBtn')?.addEventListener('click', () => this.toggleVisualizationStyle());

        // 3D controls
        document.getElementById('rotateBtn')?.addEventListener('click', () => this.toggleAutoRotate());
        document.getElementById('resetViewBtn')?.addEventListener('click', () => this.reset3DView());
        document.getElementById('colorSchemeBtn')?.addEventListener('click', () => this.changeColorScheme());

        // Feature tabs
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = e.target as HTMLElement;
                this.switchTab(target.dataset.tab!);
            });
        });

        // Export
        document.getElementById('exportBtn')?.addEventListener('click', () => this.exportAnalysis());
    }

    private async handleFile(file: File): Promise<void> {
        if (!file) return;

        // Validate file type
        const validTypes = ['audio/', 'video/'];
        if (!validTypes.some(type => file.type.startsWith(type))) {
            this.showError('Please upload a valid audio or video file');
            return;
        }

        this.currentFile = file;
        this.showLoading(true);
        this.updateLoadingStatus('Reading file...');

        try {
            // Initialize audio context
            this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
            
            // Create analyser node
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 2048;
            this.analyser.smoothingTimeConstant = 0.8;

            // Read file
            this.updateLoadingStatus('Decoding audio...');
            const arrayBuffer = await this.readFile(file);
            this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);

            // Set up audio element for playback
            const url = URL.createObjectURL(file);
            this.audioElement.src = url;
            
            // Initialize Meyda
            this.updateLoadingStatus('Initializing advanced analysis...');
            await this.initializeMeyda();

            // Perform comprehensive analysis
            this.updateLoadingStatus('Analyzing audio features...');
            const analysis = await this.performComprehensiveAnalysis();
            
            // Initialize 3D visualization
            this.updateLoadingStatus('Creating 3D visualization...');
            this.init3DSpectrogram();
            
            // Display results
            this.displayResults(analysis);
            
            // Show UI elements
            this.showUIElements();
            
            // Draw static visualizations
            this.drawWaveform();
            this.drawChromaVector(analysis.chroma);

        } catch (error) {
            console.error('Analysis error:', error);
            this.showError('Error analyzing file: ' + (error as Error).message);
        } finally {
            this.showLoading(false);
        }
    }

    private readFile(file: File): Promise<ArrayBuffer> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target!.result as ArrayBuffer);
            reader.onerror = reject;
            reader.readAsArrayBuffer(file);
        });
    }

    private async initializeMeyda(): Promise<void> {
        if (!this.audioBuffer || !this.audioContext) return;

        const source = this.audioContext.createBufferSource();
        source.buffer = this.audioBuffer;
        
        // Create Meyda analyzer with comprehensive features
        this.meydaAnalyzer = Meyda.createMeydaAnalyzer({
            audioContext: this.audioContext,
            source: source,
            bufferSize: 2048,
            featureExtractors: [
                'rms',
                'zcr',
                'energy',
                'spectralCentroid',
                'spectralFlatness',
                'spectralSlope',
                'spectralRolloff',
                'spectralSpread',
                'spectralSkewness',
                'spectralKurtosis',
                'spectralFlux',
                'loudness',
                'perceptualSpread',
                'perceptualSharpness',
                'mfcc',
                'chroma',
                'amplitudeSpectrum',
                'powerSpectrum'
            ],
            callback: (features: any) => {
                // Store features for real-time display
                this.currentFeatures = features;
            }
        });
    }

    private async performComprehensiveAnalysis(): Promise<any> {
        if (!this.audioBuffer) return {};
        
        const channelData = this.audioBuffer.getChannelData(0);
        const sampleRate = this.audioBuffer.sampleRate;
        
        // Prepare buffer for Meyda offline analysis
        const bufferSize = 2048;
        const features = [];
        
        // Analyze in chunks
        for (let i = 0; i < channelData.length - bufferSize; i += bufferSize) {
            const buffer = channelData.slice(i, i + bufferSize);
            const feature = Meyda.extract([
                'rms',
                'zcr',
                'energy',
                'spectralCentroid',
                'spectralFlatness',
                'spectralSlope',
                'spectralRolloff',
                'spectralSpread',
                'spectralSkewness',
                'spectralKurtosis',
                'spectralFlux',
                'loudness',
                'perceptualSpread',
                'perceptualSharpness',
                'mfcc',
                'chroma'
            ], buffer);
            features.push(feature);
        }

        // Calculate average features
        const avgFeatures = this.calculateAverageFeatures(features);
        
        // Additional custom analysis
        const bpm = await this.detectBPM(channelData, sampleRate);
        const key = this.detectKey(avgFeatures.chroma);
        
        return {
            ...avgFeatures,
            bpm,
            key,
            duration: this.audioBuffer.duration,
            sampleRate,
            channels: this.audioBuffer.numberOfChannels,
            fileSize: this.currentFile?.size || 0,
            fileName: this.currentFile?.name || '',
            fileType: this.currentFile?.type || ''
        };
    }

    private calculateAverageFeatures(features: any[]): any {
        const avg: any = {};
        const keys = Object.keys(features[0]);
        
        keys.forEach(key => {
            if (typeof features[0][key] === 'number') {
                avg[key] = features.reduce((sum, f) => sum + f[key], 0) / features.length;
            } else if (Array.isArray(features[0][key])) {
                avg[key] = features[0][key].map((_: any, i: number) => 
                    features.reduce((sum, f) => sum + (f[key][i] || 0), 0) / features.length
                );
            }
        });
        
        return avg;
    }

    private async detectBPM(channelData: Float32Array, sampleRate: number): Promise<number> {
        // Enhanced BPM detection using onset detection
        const bufferSize = 2048;
        const hopSize = bufferSize / 2;
        const onsets = [];
        
        // Detect onsets using spectral flux
        for (let i = 0; i < channelData.length - bufferSize; i += hopSize) {
            const buffer = channelData.slice(i, i + bufferSize);
            const flux = this.calculateSpectralFlux(buffer);
            if (flux > 0.3) { // Threshold
                onsets.push(i / sampleRate);
            }
        }
        
        // Calculate intervals between onsets
        const intervals = [];
        for (let i = 1; i < onsets.length; i++) {
            intervals.push(onsets[i] - onsets[i-1]);
        }
        
        // Find most common interval (tempo)
        if (intervals.length === 0) return 120; // Default
        
        intervals.sort((a, b) => a - b);
        const medianInterval = intervals[Math.floor(intervals.length / 2)];
        const bpm = 60 / medianInterval;
        
        // Constrain to reasonable range
        return Math.max(60, Math.min(200, Math.round(bpm)));
    }

    private calculateSpectralFlux(buffer: Float32Array): number {
        // Simple spectral flux calculation
        let flux = 0;
        for (let i = 1; i < buffer.length; i++) {
            const diff = buffer[i] - buffer[i-1];
            if (diff > 0) flux += diff;
        }
        return flux / buffer.length;
    }

    private detectKey(chroma: number[]): string {
        if (!chroma || chroma.length !== 12) return 'Unknown';
        
        const keys = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        
        // Find dominant pitch class
        let maxValue = 0;
        let dominantPitch = 0;
        for (let i = 0; i < 12; i++) {
            if (chroma[i] > maxValue) {
                maxValue = chroma[i];
                dominantPitch = i;
            }
        }
        
        // Simple major/minor detection based on thirds
        const majorThird = chroma[(dominantPitch + 4) % 12];
        const minorThird = chroma[(dominantPitch + 3) % 12];
        const mode = majorThird > minorThird ? 'Major' : 'Minor';
        
        return `${keys[dominantPitch]} ${mode}`;
    }

    private init3DSpectrogram(): void {
        const container = document.getElementById('threejsContainer');
        if (!container || !window.THREE) return;

        // Scene setup
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0a0a0a);
        
        // Camera setup
        this.camera = new THREE.PerspectiveCamera(
            75,
            container.clientWidth / container.clientHeight,
            0.1,
            1000
        );
        this.camera.position.set(0, 30, 50);
        this.camera.lookAt(0, 0, 0);

        // Renderer setup
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(container.clientWidth, container.clientHeight);
        container.appendChild(this.renderer.domElement);

        // Lighting
        const ambientLight = new THREE.AmbientLight(0x404040);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
        directionalLight.position.set(0, 1, 1);
        this.scene.add(directionalLight);

        // Create spectrogram mesh
        this.create3DSpectrogramMesh();

        // Mouse controls
        this.setupMouseControls();

        // Start animation
        this.animate3D();
    }

    private create3DSpectrogramMesh(): void {
        if (!window.THREE) return;
        
        // Create geometry for spectrogram
        const width = 50;
        const height = 20;
        const depth = 50;
        
        const geometry = new THREE.BoxGeometry(width, height, depth, 64, 32, 64);
        
        // Create gradient material
        const material = new THREE.MeshPhongMaterial({
            color: 0x667eea,
            emissive: 0x764ba2,
            emissiveIntensity: 0.2,
            shininess: 100,
            wireframe: true
        });

        this.spectrogramMesh = new THREE.Mesh(geometry, material);
        this.scene.add(this.spectrogramMesh);

        // Animate vertices based on audio data
        if (this.audioBuffer) {
            const channelData = this.audioBuffer.getChannelData(0);
            const vertices = geometry.attributes.position.array;
            
            for (let i = 0; i < vertices.length; i += 3) {
                const dataIndex = Math.floor((i / 3) * channelData.length / (vertices.length / 3));
                const audioValue = Math.abs(channelData[dataIndex] || 0);
                vertices[i + 1] += audioValue * 10; // Y-axis displacement
            }
            
            geometry.attributes.position.needsUpdate = true;
        }
    }

    private setupMouseControls(): void {
        const container = document.getElementById('threejsContainer');
        if (!container) return;
        
        let mouseX = 0;
        let mouseY = 0;
        let isMouseDown = false;

        container.addEventListener('mousedown', () => isMouseDown = true);
        container.addEventListener('mouseup', () => isMouseDown = false);
        container.addEventListener('mouseleave', () => isMouseDown = false);

        container.addEventListener('mousemove', (e) => {
            if (!isMouseDown) return;
            
            mouseX = (e.clientX / window.innerWidth) * 2 - 1;
            mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
            
            if (this.spectrogramMesh) {
                this.spectrogramMesh.rotation.y = mouseX * Math.PI;
                this.spectrogramMesh.rotation.x = mouseY * Math.PI / 2;
            }
        });
    }

    private animate3D(): void {
        requestAnimationFrame(() => this.animate3D());

        if (this.autoRotate && this.spectrogramMesh) {
            this.spectrogramMesh.rotation.y += 0.005;
        }

        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    }

    private toggleAutoRotate(): void {
        this.autoRotate = !this.autoRotate;
        const btn = document.getElementById('rotateBtn');
        if (btn) {
            btn.textContent = this.autoRotate ? 'Stop Rotation' : 'Auto Rotate';
        }
    }

    private reset3DView(): void {
        if (this.spectrogramMesh) {
            this.spectrogramMesh.rotation.set(0, 0, 0);
        }
        if (this.camera) {
            this.camera.position.set(0, 30, 50);
            this.camera.lookAt(0, 0, 0);
        }
    }

    private changeColorScheme(): void {
        if (!this.spectrogramMesh) return;
        
        this.colorScheme = (this.colorScheme + 1) % 3;
        
        const colors = [
            { color: 0x667eea, emissive: 0x764ba2 },
            { color: 0xff6b6b, emissive: 0xffd93d },
            { color: 0x4ecdc4, emissive: 0x95e1d3 }
        ];
        
        this.spectrogramMesh.material.color.setHex(colors[this.colorScheme].color);
        this.spectrogramMesh.material.emissive.setHex(colors[this.colorScheme].emissive);
    }

    private startRealtimeAnalysis(): void {
        if (!this.audioContext || !this.analyser) return;

        // Create source from audio element
        const source = this.audioContext.createMediaElementSource(this.audioElement);
        source.connect(this.analyser);
        this.analyser.connect(this.audioContext.destination);

        // Start audio playback
        this.audioElement.play();

        // Start visualization
        this.drawRealtimeFrequency();
    }

    private stopRealtimeAnalysis(): void {
        this.audioElement.pause();
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
    }

    private drawRealtimeFrequency(): void {
        if (!this.analyser || !this.realtimeCtx) return;

        const canvas = this.realtimeCanvas;
        const ctx = this.realtimeCtx;
        const bufferLength = this.analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        const draw = () => {
            this.animationId = requestAnimationFrame(draw);
            this.analyser!.getByteFrequencyData(dataArray);

            // Clear canvas
            ctx.fillStyle = 'rgba(10, 10, 30, 0.2)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            if (this.visualizationStyle === 'bars') {
                this.drawFrequencyBars(ctx, canvas, dataArray);
            } else if (this.visualizationStyle === 'wave') {
                this.drawWaveformStyle(ctx, canvas, dataArray);
            } else if (this.visualizationStyle === 'circle') {
                this.drawCircularVisualization(ctx, canvas, dataArray);
            }
        };

        draw();
    }

    private drawFrequencyBars(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, dataArray: Uint8Array): void {
        const barWidth = (canvas.width / dataArray.length) * 2.5;
        let x = 0;

        for (let i = 0; i < dataArray.length; i++) {
            const barHeight = (dataArray[i] / 255) * canvas.height;
            
            // Create gradient
            const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
            gradient.addColorStop(0, '#764ba2');
            gradient.addColorStop(0.5, '#667eea');
            gradient.addColorStop(1, '#f093fb');
            
            ctx.fillStyle = gradient;
            ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
            
            x += barWidth + 1;
        }
    }

    private drawWaveformStyle(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, dataArray: Uint8Array): void {
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#667eea';
        ctx.beginPath();

        const sliceWidth = canvas.width / dataArray.length;
        let x = 0;

        for (let i = 0; i < dataArray.length; i++) {
            const v = dataArray[i] / 128.0;
            const y = v * canvas.height / 2;

            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }

            x += sliceWidth;
        }

        ctx.stroke();
    }

    private drawCircularVisualization(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, dataArray: Uint8Array): void {
        const centerX = canvas.width / 2;
        const centerY = canvas.height / 2;
        const radius = Math.min(centerX, centerY) - 20;

        for (let i = 0; i < dataArray.length; i++) {
            const angle = (i / dataArray.length) * Math.PI * 2;
            const barHeight = (dataArray[i] / 255) * radius;
            
            ctx.save();
            ctx.translate(centerX, centerY);
            ctx.rotate(angle);
            
            const gradient = ctx.createLinearGradient(0, 0, 0, barHeight);
            gradient.addColorStop(0, '#667eea');
            gradient.addColorStop(1, '#f093fb');
            
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, 2, barHeight);
            ctx.restore();
        }
    }

    private toggleVisualizationStyle(): void {
        const styles: Array<'bars' | 'wave' | 'circle'> = ['bars', 'wave', 'circle'];
        const currentIndex = styles.indexOf(this.visualizationStyle);
        this.visualizationStyle = styles[(currentIndex + 1) % styles.length];
    }

    private drawWaveform(): void {
        if (!this.audioBuffer || !this.waveformCtx) return;

        const canvas = this.waveformCanvas;
        const ctx = this.waveformCtx;
        const channelData = this.audioBuffer.getChannelData(0);
        
        canvas.width = canvas.offsetWidth;
        canvas.height = canvas.offsetHeight;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#667eea';
        ctx.beginPath();
        
        const sliceWidth = canvas.width / channelData.length;
        let x = 0;
        
        for (let i = 0; i < channelData.length; i += 100) { // Sample every 100th point
            const y = (1 + channelData[i]) * canvas.height / 2;
            
            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
            
            x += sliceWidth * 100;
        }
        
        ctx.stroke();
    }

    private drawChromaVector(chroma: number[]): void {
        if (!chroma || !this.chromaCtx) return;

        const canvas = this.chromaCanvas;
        const ctx = this.chromaCtx;
        
        canvas.width = canvas.offsetWidth;
        canvas.height = canvas.offsetHeight;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        const barWidth = canvas.width / 12;
        const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        
        chroma.forEach((value, i) => {
            const barHeight = value * canvas.height;
            
            const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
            gradient.addColorStop(0, '#764ba2');
            gradient.addColorStop(1, '#f093fb');
            
            ctx.fillStyle = gradient;
            ctx.fillRect(i * barWidth, canvas.height - barHeight, barWidth - 2, barHeight);
            
            // Draw note labels
            ctx.fillStyle = '#fff';
            ctx.font = '12px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(notes[i], i * barWidth + barWidth/2, canvas.height - 5);
        });
    }

    private displayResults(analysis: any): void {
        // Main stats
        this.updateStat('bpmValue', Math.round(analysis.bpm));
        this.updateStat('keyValue', analysis.key);
        this.updateStat('rmsValue', analysis.rms?.toFixed(3));
        this.updateStat('zcrValue', analysis.zcr?.toFixed(0));
        this.updateStat('centroidValue', analysis.spectralCentroid?.toFixed(0));
        this.updateStat('rolloffValue', analysis.spectralRolloff?.toFixed(0));
        this.updateStat('fluxValue', analysis.spectralFlux?.toFixed(3));
        this.updateStat('energyValue', analysis.energy?.toFixed(3));
        this.updateStat('loudnessValue', analysis.loudness?.specific?.toFixed(1));
        this.updateStat('spreadValue', analysis.perceptualSpread?.toFixed(3));
        this.updateStat('sharpnessValue', analysis.perceptualSharpness?.toFixed(3));
        this.updateStat('kurtosisValue', analysis.spectralKurtosis?.toFixed(3));

        // Technical details
        this.updateStat('durationValue', this.formatDuration(analysis.duration));
        this.updateStat('sampleRateValue', `${(analysis.sampleRate / 1000).toFixed(1)}k`);
        this.updateStat('bitDepthValue', '16 bit'); // Estimated
        this.updateStat('channelsValue', analysis.channels === 2 ? 'Stereo' : 'Mono');
        this.updateStat('fileSizeValue', this.formatFileSize(analysis.fileSize));
        this.updateStat('codecValue', this.getCodecFromType(analysis.fileType));

        // Spectral features
        this.updateStat('flatnessValue', analysis.spectralFlatness?.toFixed(4));
        this.updateStat('slopeValue', analysis.spectralSlope?.toFixed(4));
        this.updateStat('skewnessValue', analysis.spectralSkewness?.toFixed(3));
        this.updateStat('spectralSpreadValue', analysis.spectralSpread?.toFixed(0));
        this.updateStat('crestValue', (analysis.rms ? (1 / analysis.rms) : 0).toFixed(2));
        this.updateStat('peakFreqValue', analysis.spectralCentroid?.toFixed(0));

        // MFCC
        if (analysis.mfcc && Array.isArray(analysis.mfcc)) {
            const mfccContainer = document.getElementById('mfccContainer');
            if (mfccContainer) {
                mfccContainer.innerHTML = '';
                analysis.mfcc.forEach((value: number, i: number) => {
                    const div = document.createElement('div');
                    div.className = 'stat-card';
                    div.innerHTML = `
                        <div class="stat-label">MFCC ${i + 1}</div>
                        <div class="stat-value">${value.toFixed(2)}</div>
                    `;
                    mfccContainer.appendChild(div);
                });
            }
        }

        // Chroma analysis
        if (analysis.chroma) {
            const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
            const maxChroma = Math.max(...analysis.chroma);
            const dominantIndex = analysis.chroma.indexOf(maxChroma);
            this.updateStat('dominantPitchValue', notes[dominantIndex]);
            this.updateStat('tonalityValue', (maxChroma * 100).toFixed(0) + '%');
            this.updateStat('modeValue', analysis.key.includes('Major') ? 'Major' : 'Minor');
        }
    }

    private updateStat(id: string, value: string | number): void {
        const element = document.getElementById(id);
        if (element && value !== undefined && value !== null) {
            // Extract unit if present
            const match = element.innerHTML.match(/<span class="stat-unit">.*?<\/span>/);
            if (match) {
                element.innerHTML = value + match[0];
            } else {
                element.textContent = value.toString();
            }
        }
    }

    private formatDuration(seconds: number): string {
        if (typeof seconds !== 'number' || isNaN(seconds)) return '--:--';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        const ms = Math.floor((seconds % 1) * 100);
        return `${mins}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
    }

    private formatFileSize(bytes: number): string {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return (bytes / Math.pow(k, i)).toFixed(2) + ' ' + sizes[i];
    }

    private getCodecFromType(type: string): string {
        if (type.includes('mpeg')) return 'MP3';
        if (type.includes('wav')) return 'WAV';
        if (type.includes('ogg')) return 'OGG';
        if (type.includes('webm')) return 'WebM';
        if (type.includes('mp4')) return 'AAC/MP4';
        if (type.includes('flac')) return 'FLAC';
        return 'Unknown';
    }

    private switchTab(tabName: string): void {
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.toggle('active', (btn as HTMLElement).dataset.tab === tabName);
        });

        // Update tab content
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.toggle('active', content.id === `${tabName}Tab`);
        });
    }

    private showUIElements(): void {
        document.getElementById('audioPlayerContainer')?.classList.add('active');
        document.getElementById('realtimeAnalyzer')?.classList.add('active');
        document.getElementById('spectrogram3d')?.classList.add('active');
        document.getElementById('statsGrid')?.classList.add('active');
        document.getElementById('featuresTabs')?.classList.add('active');
        document.getElementById('waveformContainer')?.classList.add('active');
        document.getElementById('exportSection')?.classList.add('active');
    }

    private exportAnalysis(): void {
        const analysis = {
            file: {
                name: this.currentFile?.name,
                size: this.formatFileSize(this.currentFile?.size || 0),
                type: this.currentFile?.type
            },
            audio: {
                duration: document.getElementById('durationValue')?.textContent,
                sampleRate: document.getElementById('sampleRateValue')?.textContent,
                channels: document.getElementById('channelsValue')?.textContent,
                codec: document.getElementById('codecValue')?.textContent
            },
            musical: {
                bpm: document.getElementById('bpmValue')?.textContent,
                key: document.getElementById('keyValue')?.textContent,
                dominantPitch: document.getElementById('dominantPitchValue')?.textContent,
                tonality: document.getElementById('tonalityValue')?.textContent,
                mode: document.getElementById('modeValue')?.textContent
            },
            spectral: {
                centroid: document.getElementById('centroidValue')?.textContent,
                rolloff: document.getElementById('rolloffValue')?.textContent,
                flux: document.getElementById('fluxValue')?.textContent,
                flatness: document.getElementById('flatnessValue')?.textContent,
                slope: document.getElementById('slopeValue')?.textContent,
                spread: document.getElementById('spectralSpreadValue')?.textContent,
                skewness: document.getElementById('skewnessValue')?.textContent,
                kurtosis: document.getElementById('kurtosisValue')?.textContent
            },
            perceptual: {
                loudness: document.getElementById('loudnessValue')?.textContent,
                energy: document.getElementById('energyValue')?.textContent,
                rms: document.getElementById('rmsValue')?.textContent,
                zcr: document.getElementById('zcrValue')?.textContent,
                perceptualSpread: document.getElementById('spreadValue')?.textContent,
                perceptualSharpness: document.getElementById('sharpnessValue')?.textContent
            },
            timestamp: new Date().toISOString()
        };

        const dataStr = JSON.stringify(analysis, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
        
        const link = document.createElement('a');
        link.setAttribute('href', dataUri);
        link.setAttribute('download', `audio_analysis_${Date.now()}.json`);
        link.click();
    }

    private showLoading(show: boolean): void {
        this.loadingOverlay.classList.toggle('active', show);
    }

    private updateLoadingStatus(status: string): void {
        this.loadingStatus.textContent = status;
    }

    private showError(message: string): void {
        this.errorMessage.textContent = message;
        this.errorMessage.classList.add('active');
        setTimeout(() => {
            this.errorMessage.classList.remove('active');
        }, 5000);
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    new AdvancedAudioAnalyzer();
});