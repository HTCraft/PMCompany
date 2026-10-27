class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = [];
    this._buffered = 0;
    // 16000 Гц * 4 байта (Float32) * 0.25 сек = 16000 * 0.25 = 4000 сэмплов
    // Отправляем каждые ~250 мс, как раньше с MediaRecorder
    this._chunkSize = 4000;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;

    const channelData = input[0]; // Float32Array
    for (let i = 0; i < channelData.length; i++) {
      this._buffer.push(channelData[i]);
    }
    this._buffered += channelData.length;

    while (this._buffered >= this._chunkSize) {
      const chunk = new Float32Array(this._chunkSize);
      for (let i = 0; i < this._chunkSize; i++) {
        chunk[i] = this._buffer[i];
      }
      this._buffer = this._buffer.slice(this._chunkSize);
      this._buffered -= this._chunkSize;
      this.port.postMessage(chunk);
    }

    return true;
  }
}

registerProcessor('pcm-processor', PCMProcessor);