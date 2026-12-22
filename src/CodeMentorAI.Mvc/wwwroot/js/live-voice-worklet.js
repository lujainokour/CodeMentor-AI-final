/* Live voice capture: forwards microphone frames to the page. No audio is stored or sent from here. */
class CmLiveVoiceCapture extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel && channel.length) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor('cm-live-voice-capture', CmLiveVoiceCapture);
