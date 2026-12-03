let detectorPromise;
const sdk = './mediapipe';
const model = new URL('./mediapipe/hand_landmarker.task', import.meta.url).href;

function loadDetector() {
  detectorPromise ??= (async () => {
    const { FilesetResolver, HandLandmarker } = await import(sdk + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(new URL(sdk + '/wasm', import.meta.url).href);
    return HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: model, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: .48,
      minHandPresenceConfidence: .46,
      minTrackingConfidence: .46
    });
  })().catch(error => {
    detectorPromise = undefined;
    throw error;
  });
  return detectorPromise;
}

export function trackHands(video, { onReady, onFrame, onError }) {
  let stream, frame, stopped = false;
  let lastFrame = -Infinity, lastVideoTime = -1;

  function stop() {
    stopped = true;
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    video.hidden = true;
  }

  function fail(error) {
    if (stopped) return;
    stop();
    onError(error);
  }

  (async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera security context unavailable');
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
      });
      if (stopped) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => fail(new Error('Camera disconnected'))));
      video.srcObject = stream;
      await video.play();
      if (stopped) return;
      video.hidden = false;
      const detector = await loadDetector();
      if (stopped) return;
      onReady();
      function read(now) {
        if (stopped) return;
        try {
          if (video.readyState >= 2 && now - lastFrame >= 58 && video.currentTime !== lastVideoTime) {
            lastFrame = now;
            lastVideoTime = video.currentTime;
            const result = detector.detectForVideo(video, now);
            onFrame(result.landmarks, video.videoWidth / video.videoHeight, now);
          }
          frame = requestAnimationFrame(read);
        } catch (error) {
          fail(error);
        }
      }
      frame = requestAnimationFrame(read);
    } catch (error) {
      fail(error);
    }
  })();
  return stop;
}
