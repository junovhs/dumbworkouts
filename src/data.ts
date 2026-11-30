// All workout content lives here. Edit freely.
// video: main YouTube id. alts: backups ("Try another video" cycles through them).
// shape: "tall" = vertical short (9:16), "wide" = normal video (16:9).
// Clip boundaries select the demonstration, including in previews and on replays.
const demoClip = (id: string, shape: VideoShape, startSeconds: number, endSeconds: number): ExerciseVideo =>
  ({ id, shape, clip: { startSeconds, endSeconds } });

window.EXERCISES = {
  gobletSquat: {
    name: "Goblet Squat", dumbbells: 1, reps: "10–12 reps",
    cues: ["Hold 1 dumbbell at your chest", "Sit down and back", "Lower slowly, about 3 seconds"],
    video: demoClip("lRYBbchqxtI", "tall", 18, 20.6),
    alts: [demoClip("7-80HiXX1K8", "tall", 8, 15), demoClip("CkFzgR55gho", "wide", 80, 85.5)],
  },
  rdl: {
    name: "Romanian Deadlift", dumbbells: 2, reps: "10–12 reps",
    cues: ["Hold both dumbbells in front", "Push hips back", "Soft knees, flat back"],
    video: demoClip("vnEANU7BqqY", "tall", 20, 24.8),
    alts: [demoClip("hu3jRvTc_po", "tall", 4.4, 8.4), demoClip("5WxMW-Fu5KU", "wide", 10, 17.5)],
  },
  reverseLunge: {
    name: "Reverse Lunge", dumbbells: 2, reps: "8 reps each leg",
    cues: ["Step back gently", "Front foot stays planted", "Use bodyweight first if needed"],
    tip: "If needed: Chair Sit-to-Stand instead",
    video: { id: "J9MpoAQCjos", shape: "tall" }, alts: [{ id: "Q2k3kYbtOcI", shape: "wide" }, { id: "xrPteyQLGAo", shape: "wide" }],
  },
  gluteBridge: {
    name: "Dumbbell Glute Bridge", dumbbells: 1, reps: "12–15 reps",
    cues: ["1 dumbbell across your hips", "Push through your feet", "Squeeze glutes at the top"],
    video: { id: "iOrJXNUH3to", shape: "tall" }, alts: [{ id: "PSMW7iSi2BU", shape: "wide" }, { id: "E6VLOEz7tWE", shape: "wide" }],
  },
  suitcaseMarch: {
    name: "Suitcase March", dumbbells: 1, reps: "30 alternating lifts per hand", sides: ["Dumbbell in LEFT hand", "Dumbbell in RIGHT hand"],
    cues: ["Hold one dumbbell at your side", "Alternate legs for 30 lifts, 15 per leg", "Keep shoulders level and repeat with the dumbbell in your other hand"],
    video: demoClip("TLjp2UAl1JQ", "wide", 15, 25),
    alts: [
      demoClip("LhX0EnTvPE4", "wide", 9, 19),
      demoClip("MJy2__aHv2Y", "tall", 5, 11.5),
      demoClip("DeMrcRuwsQg", "tall", 4.2, 11.4),
      demoClip("PaxSuVXsQls", "wide", 1, 8.2),
    ],
  },
  floorPress: {
    name: "Dumbbell Floor Press", dumbbells: 2, reps: "10–12 reps",
    cues: ["1 dumbbell in each hand", "Press straight up", "Elbows about 45°"],
    video: demoClip("UBmpZ7l5Nlk", "tall", 27.5, 34),
    alts: [demoClip("T0Y3OBF1bNI", "wide", 2.4, 8.7), demoClip("_KwWsz38j6M", "wide", 10, 20)],
  },
  overheadPress: {
    name: "Dumbbell Overhead Press", dumbbells: 2, reps: "8–10 reps",
    cues: ["Start at shoulders", "Press overhead", "Keep ribs down"],
    tip: "Too hard? Do 1 dumbbell at a time",
    video: demoClip("wO0l5jW2NtQ", "tall", 22, 28.2),
    alts: [demoClip("UcakkCPy-rk", "tall", 1, 10.5), demoClip("ldABahTUB0U", "tall", 21.8, 26.4)],
  },
  serratusPunch: {
    name: "Dumbbell Serratus Punch", dumbbells: 2, reps: "12–15 reps", pattern: "push",
    cues: ["Lie on your back with light dumbbells above your shoulders", "Keep your elbows still and reach toward the ceiling", "Let your shoulder blades settle back down slowly"],
    tip: "Use light dumbbells or go unweighted. Keep the reach small.",
    video: demoClip("_WtiE3R-MLk", "wide", 11, 22),
    alts: [],
  },
  lateralRaise: {
    name: "Lateral Raise", dumbbells: 2, reps: "10–12 reps",
    cues: ["Soft elbows", "Raise to shoulder height", "Lower slowly"],
    video: { id: "xyK8UiC-BUw", shape: "tall" }, alts: [{ id: "Kl3LEzQ5Zqs", shape: "tall" }, { id: "XPPfnSEATJA", shape: "wide" }, { id: "eaM8JxEn6Ig", shape: "tall" }, { id: "SHvXdGxTLm0", shape: "tall" }],
  },
  tricepsExtension: {
    name: "Overhead Triceps Extension", dumbbells: 1, reps: "10–12 reps",
    cues: ["Hold 1 dumbbell with both hands", "Elbows point up", "Straighten arms smoothly"],
    video: { id: "AYqg9S5FrUU", shape: "tall" }, alts: [{ id: "IJ6J7EKprsc", shape: "wide" }, { id: "-Vyt2QdsR7E", shape: "wide" }, { id: "QKfRhY8qvhg", shape: "tall" }],
  },
  floorFly: {
    name: "Floor Chest Fly", dumbbells: 2, reps: "8–10 reps",
    cues: ["Slight bend in elbows", "Open until arms touch the floor", "Bring arms together slowly"],
    tip: "Smaller range is okay",
    video: { id: "WwWg5VksY18", shape: "tall" }, alts: [{ id: "bgC53-J-6gA", shape: "wide" }, { id: "fUWA_KAXKyQ", shape: "tall" }],
  },
  bentOverRow: {
    name: "Bent-Over Row", dumbbells: 2, reps: "10–12 reps",
    cues: ["Flat back, hinge at hips", "Drive elbows toward hips"],
    video: demoClip("K0lda9eQfNo", "tall", 0, 3.8),
    alts: [
      demoClip("vN8xskk-7G8", "tall", 53, 57.8),
      demoClip("6gvmcqr226U", "wide", 2, 10),
      demoClip("IOOLhrkN_NI", "tall", 15, 21),
    ],
  },
  oneArmRow: {
    name: "One-Arm Row (no bench)", dumbbells: 1, reps: "10 reps each side",
    cues: ["Free hand on your knee or a chair", "Pull elbow back", "Keep torso still"],
    video: { id: "Sxqw-AoClcI", shape: "tall" }, alts: [{ id: "IbWwSHwGEJ8", shape: "tall" }, { id: "L_aTduY-mSg", shape: "tall" }, { id: "tDgQx0W1JP0", shape: "wide" }],
  },
  rearDeltFly: {
    name: "Rear Delt Fly", dumbbells: 2, reps: "12–15 reps",
    cues: ["Soft bend in elbows", "Lift arms wide", "Squeeze shoulder blades"],
    video: { id: "M3udJ4o7ndU", shape: "tall" }, alts: [{ id: "apcNuGp97sY", shape: "tall" }, { id: "__xmBVfQMLc", shape: "tall" }, { id: "62IAwMoHawI", shape: "tall" }],
  },
  hammerCurl: {
    name: "Hammer Curl", dumbbells: 2, reps: "10–12 reps",
    cues: ["Palms face in", "Keep elbows close to body"],
    video: { id: "0qzSDAfBzSw", shape: "tall" }, alts: [{ id: "VqoFbCmRyyk", shape: "tall" }, { id: "EXzrRuekzLU", shape: "tall" }, { id: "vm0zV_WQerE", shape: "tall" }],
  },
  concentrationCurl: {
    name: "Concentration Curl", dumbbells: 1, reps: "10 reps each side",
    cues: ["Sit on a chair or couch edge", "Brace elbow on inner thigh", "Curl with control"],
    video: { id: "5Jv-CYmT25E", shape: "tall" }, alts: [{ id: "0CWxnhSyPtU", shape: "tall" }, { id: "VMbDQ8PZazY", shape: "wide" }, { id: "TYrurDZTj9I", shape: "tall" }],
  },
  deadBug: {
    name: "Dead Bug", dumbbells: 0, reps: "8 reps each side",
    cues: ["Low back gently pressed down", "Lower opposite arm and leg", "Move slowly"],
    tip: "Bodyweight is fine",
    video: { id: "DqLL45uk2Tk", shape: "tall" }, alts: [{ id: "o4GKiEoYClI", shape: "wide" }, { id: "GbSC02oU3To", shape: "wide" }],
  },
  birdDog: {
    name: "Bird Dog", dumbbells: 0, reps: "8 reps each side",
    cues: ["Hands under shoulders", "Reach long through arm and leg", "Keep hips level"],
    tip: "Move slowly and stay steady",
    video: { id: "_1j_HWknGLg", shape: "tall" }, alts: [{ id: "QVRtIHp9h-M", shape: "wide" }, { id: "xEDnlOxeJH4", shape: "wide" }, { id: "X0FpQEjEA40", shape: "tall" }, { id: "knsOPG88idk", shape: "tall" }],
  },
  russianTwist: {
    name: "Russian Twist", dumbbells: 1, reps: "16–20 twists",
    cues: ["Lean back slightly", "Rotate torso, not just arms", "No swinging"],
    tip: "Go bodyweight if needed",
    video: { id: "MKfv0WiTeEQ", shape: "tall" }, alts: [{ id: "pzMWYoeSCzw", shape: "wide" }, { id: "FShbaqrGGu4", shape: "wide" }],
  },
};

// Muscles: plain-language info + which body-map regions light up (see bodymap.js).
window.DAYS = [
  { n: 1, title: "Lower Body + Glutes", focus: "Legs, glutes, and a little core support", color: "#e8336b",
    moves: ["gobletSquat", "rdl", "reverseLunge", "gluteBridge", "suitcaseMarch"] },
  { n: 2, title: "Chest + Shoulders + Triceps", focus: "Chest, shoulders, and triceps", color: "#f08a24",
    moves: ["floorPress", "overheadPress", "lateralRaise", "tricepsExtension", "floorFly"] },
  { n: 3, title: "Back + Biceps", focus: "Strong back, better posture, stronger arms", color: "#8a5cf6",
    moves: ["bentOverRow", "oneArmRow", "rearDeltFly", "hammerCurl", "concentrationCurl"] },
  { n: 4, title: "Core + Glutes + Posture", focus: "Core strength, glute activation, posture", color: "#14a39a",
    moves: ["gluteBridge", "deadBug", "suitcaseMarch", "birdDog", "russianTwist"] },
];

const upperBody = {
  title: "Workout A · Upper Body", color: "#8a5cf6",
  moves: ["floorPress", "bentOverRow", "overheadPress", "serratusPunch"],
  prescription: {
    floorPress: "10–15 reps",
    bentOverRow: "10–15 reps",
    overheadPress: "8–12 reps",
    serratusPunch: "12–15 reps · light or unweighted",
  },
};
const lowerBody = {
  title: "Workout B · Lower Body & Core", color: "#e8336b",
  moves: ["gobletSquat", "rdl", "suitcaseMarch"],
  prescription: {
    gobletSquat: "12–20 reps",
    rdl: "12–20 reps",
    suitcaseMarch: "30 alternating lifts per hand · 15 per leg",
  },
};
window.DEFAULT_DAYS = [
  { ...upperBody, n: 1, weekday: 1 },
  { ...lowerBody, n: 2, weekday: 2 },
  { ...upperBody, n: 3, weekday: 4 },
  { ...lowerBody, n: 4, weekday: 5 },
];

window.RULES = [
  "Complete every exercise before starting the next circuit round",
  "Rest 30–60 seconds between exercises, longer if needed",
  "Use your 20 lb dumbbells where comfortable",
  "Maintain controlled form",
  "Avoid movements that aggravate your shoulder",
  "When you’re ready, set My Plan to three complete rounds",
];

// Who demonstrates each video (for the Videos: Women / Men setting). Unlisted ids (animations,
// unclear clips) count as a match for either choice.
window.PRESENTER = {};
[
  "-Vyt2QdsR7E", "0CWxnhSyPtU", "36vnWAkL7ZQ", "3vGZyXRZ298", "6gvmcqr226U", "6r0N8oaU4ko", "8fZxWTiIJWo",
  "9AXSxa-iB0w", "ADXZdHAiFJg", "AYqg9S5FrUU", "D9Z8GpyNGi0", "DA4FVJH2PnU", "DqLL45uk2Tk", "E6VLOEz7tWE",
  "EK8OS6DZEwQ", "GFosoEmNAQA", "GhtIRFqClwE", "IJ6J7EKprsc", "IOOLhrkN_NI", "J9MpoAQCjos", "K0oHBV6w3T8",
  "Kl3LEzQ5Zqs", "MJvazUpmdZU", "MKfv0WiTeEQ", "NqL21LLv5ak", "NxJz1BTiSnQ", "O7IT2BbYC6k", "OJ2wlRMVn5g",
  "PzDbmqL6qo8", "R_fJ6H3FlVw", "TYrurDZTj9I", "Tc1TsAdoDRo", "UBmpZ7l5Nlk", "VMbDQ8PZazY", "VqoFbCmRyyk",
  "WwWg5VksY18", "XPPfnSEATJA", "XQyUlYxTGuM", "YBxfr3La96E", "__xmBVfQMLc", "_m0z8EgqlVY", "_r7FCi7e-Fw",
  "a1xnrwNkMkA", "a9lx_T0f7yc", "abYz-R6YNXU", "apcNuGp97sY", "bnCGbY7hu5I", "cUJc9ZaSqbU", "hlth_Of9LEc",
  "hu3jRvTc_po", "iDbSKR6_jJQ", "lRYBbchqxtI", "ldABahTUB0U", "o4GKiEoYClI", "qB_bC7-CQjI", "qW2ps30p9m4",
  "r320kgGBBWs", "tDgQx0W1JP0", "vm0zV_WQerE", "wO0l5jW2NtQ", "wklI-e2WpFQ", "xg0qzjFcono", "xyK8UiC-BUw",
  "zteT9sVYOSM",
  "DeMrcRuwsQg", "PaxSuVXsQls", "X0FpQEjEA40", "knsOPG88idk", "-sTDH8Chc1E", "msfdrPWJ-9o", "DvPSiJ6FPxU", "i3FT7g-UpNg", "De9OUZz5W_I", "O3pmXUqgsU4", "H02OuhfYtoM", "ElCIiU1FWxg", "rngJ3yYCX6g", "oVSlEf9qj1A", "tfx_W3WJKks", "aJUtDmOtZC4", "JsDRMr1T7Is", "iqP1OF0atKM"
].forEach((id) => (window.PRESENTER[id] = "m"));
[
  "-IlIs1LhVDY", "-mJAo1_zE7k", "-rQv_Lbn3Gk", "0qzSDAfBzSw", "0z0NEUtwxF0", "13d3DCI_-BI", "1EqGnNuUalk",
  "2ea3_b9rFdM", "4LYL84PV3AY", "5Jv-CYmT25E", "5WxMW-Fu5KU", "5b4TonBLVgM", "62IAwMoHawI", "6B5pXXAd9OU",
  "7-80HiXX1K8", "73udYXFW7dg", "8ANwlFziwtk", "91EUeiZsSNc", "9prcXIdXev0", "CP8FnbRod6Q", "CX0OPjpkUBE",
  "CkFzgR55gho", "CwlagttgD5Y", "DYw8QTutJ60", "E36nkfxG15U", "EXzrRuekzLU", "EYr4pewiBQo", "F1utkqNL9hA",
  "FShbaqrGGu4", "Fck2BoZ_dXo", "GbSC02oU3To", "I1eq_u2snYI", "IACvsUqSqcA", "IRkRgk2Gc1E", "ITyJfMetA8s",
  "IbWwSHwGEJ8", "IrJBHdyZXFo", "K0lda9eQfNo", "KDmxshCrqA4", "KoXAfvFB-YY", "KsYwYl13IDc", "Kthqc3yyyK4",
  "L3Nlm_x3c6Q", "L_aTduY-mSg", "LhX0EnTvPE4", "LryFP0rlPG0", "M3udJ4o7ndU", "MJy2__aHv2Y", "MkyIs2uLjDo",
  "NCzebKJUN8c", "O8k_pNbSOVM", "ORO64L7Iz4w", "OxWZ-G-RdCM", "PSMW7iSi2BU", "Q2k3kYbtOcI", "QVRtIHp9h-M",
  "QuAQZ5faoAE", "SJ1Xuz9D-ZQ", "SQWgbL0YGas", "Sxqw-AoClcI", "T0Y3OBF1bNI", "TLjp2UAl1JQ", "UBTnZaJS398",
  "UcakkCPy-rk", "V1NKta2znwU", "VA9z64mNSCw", "Wcmg-3iHwjQ", "XIfYC7xsInU", "XcPDvQlwPKg", "XkiiUjR_zJ4",
  "Y0G0DqWsSuM", "Y3Mj5CsLcOQ", "Y40n8JJ_Fu0", "YJdQCJGsOGk", "YxwXmbxly6s", "ZOWNWH8szDI", "ZmoRvRrgBj0",
  "_1j_HWknGLg", "_KwWsz38j6M", "aVikygf5YKA", "bgC53-J-6gA", "d3zns5GlncI", "du-5zccAfdM", "f-RQq1fCX34",
  "fUWA_KAXKyQ", "gFyIjunfbbg", "guAKp7vHzqQ", "gvtJGZvZO8E", "h5TmdMMtIT4", "iOrJXNUH3to", "kHgMJOpDGRQ",
  "kK4O5YZYSG8", "mKL3k6buTe0", "nll7MQwLNwo", "nxylkhcpRGM", "okn5Jo0BdOk", "plb5jEO4Unw", "pzMWYoeSCzw",
  "qBqKuEQl9sI", "sevOYS5vp7U", "t0dnWvIfAZ0", "tSz-vQYacZs", "vGuyEm2KWSI", "vN8xskk-7G8", "va6aW8jnNEM",
  "vnEANU7BqqY", "wbsT9xBVewM", "xEDnlOxeJH4", "xrPteyQLGAo", "yFxqt9Oku9A", "yaamXQLtB9M", "zNGamFp460o",
  "eaM8JxEn6Ig", "SHvXdGxTLm0", "QKfRhY8qvhg"
].forEach((id) => (window.PRESENTER[id] = "f"));
