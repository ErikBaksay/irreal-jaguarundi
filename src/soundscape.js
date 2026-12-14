// The shared context also plays interface cues. Fade only the ambient bus.
export function createSoundscape(audio) {
  let active=null
  return function setEnabled(enabled) {
    if(enabled===!!active) return
    const now=audio.currentTime
    if(!enabled) {
      active.bus.gain.setTargetAtTime(0,now,.025)
      for(const voice of active.voices) voice.stop(now+.24)
      active=null
      return
    }

    const bus=audio.createGain()
    bus.gain.value=0
    bus.gain.setTargetAtTime(1,now,.75)
    bus.connect(audio.destination)
    const voices=new Set()
    active={bus,voices}

    // Each voice schedules its successor on the audio clock, so a suspended
    // context never accumulates a backlog of notes.
    function note(hz,level,pan,delay,attack,decay,next) {
      const start=audio.currentTime+delay
      const tone=audio.createOscillator()
      const envelope=audio.createGain()
      const stereo=audio.createStereoPanner()
      stereo.pan.value=pan
      tone.frequency.value=hz
      envelope.gain.setValueAtTime(0,start)
      envelope.gain.linearRampToValueAtTime(level,start+attack)
      if(attack>1) envelope.gain.linearRampToValueAtTime(level*.42,start+attack+decay*.76)
      envelope.gain.exponentialRampToValueAtTime(.000001,start+attack+decay)
      tone.connect(envelope).connect(stereo).connect(bus)
      voices.add(tone)
      tone.onended=()=>{
        voices.delete(tone)
        if(active?.bus===bus) next()
        else if(!voices.size) bus.disconnect()
      }
      tone.start(start)
      tone.stop(start+attack+decay)
    }

    // Stagger open fifths over a quiet C2 drone with a slow acoustic beat.
    function pad(hz,level,pan,delay) {
      note(hz,level,pan,delay,4+Math.random()*5,18+Math.random()*8,
        ()=>pad(hz,level,pan,0))
    }
    pad(65.41,.006,0,0)
    pad(65.56,.004,0,1)
    pad(130.81,.008,-.25,0)
    pad(196,.006,.32,1)
    pad(261.8,.004,.5,6)
    pad(293.66,.003,-.5,12)

    function chime() {
      const hz=[392,440,523.25,659.25,784][Math.floor(Math.random()*5)]
      const pan=Math.random()-.5
      const delay=5+Math.random()*12
      note(hz,.004,pan,delay,.12,6,chime)
      note(hz*2.003,.0009,-pan,delay,.06,2,()=>{})
      note(hz*.999,.0016,-pan,delay+.52,.35,4,()=>{})
    }
    chime()
  }
}
