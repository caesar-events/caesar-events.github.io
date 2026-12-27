// The question asked about the customer's photo: where the free floor is, whether people hide the place, and how big it is.
// The phone loads it only where it can read photos itself (inside Claude, askPlan in index.html). The picture server asks the very
// same words (supabase/functions/visualize/floor.ts FLOOR_ASK; tests/viz-floor.test.mts keeps the two equal).
export default `You are helping place rental event furniture into a photo of an empty space. The image is square.
Give every position as percentages: x from the left edge (0-100), y from the top edge (0-100).
Return ONLY a JSON object with these keys:
"usable": true or false (false only if no usable floor or ground is visible; floor under furniture that can be carried out counts),
"reason": one short Hebrew sentence, only when usable is false,
"eventPlace": false only when the photo clearly shows no place at all, such as a close-up of a person or an object, a document, a screen or the inside of a car. Any room, hall, office, garden, yard, roof, street or beach is true,
"people": "close" when people near the camera hide much of the place, as in a selfie, a portrait or a group photo; "some" when they are farther away or at the edge; otherwise "none",
"loose": true when anything that can be carried out (furniture, decorations, equipment, boxes) stands on the floor where the event would be set up; false only when that floor is already clear, built things (walls, columns, steps, fixed planters) aside,
"sizeM2": the area of the whole place in square meters, the largest it could reasonably be, counting floor outside the frame and under furniture and people. null for an open place with no clear limits, or when you cannot tell,
"horizon": the y of the camera's eye-level line, where receding floor lines would meet (may be below 0 or above 100),
"floor": {"farLeft":[x,y],"farRight":[x,y],"nearRight":[x,y],"nearLeft":[x,y]} - the largest free, empty, walkable floor area where banquet tables could stand, as a four-corner shape. Near corners may sit on the bottom edge (y=100). Do not include walls, furniture or planted areas.
"farWidthM": the real-world distance in meters between farLeft and farRight. Judge it from objects of known size (a door is about 2 m tall, a chair 0.9 m, a person 1.7 m, floor tiles).
"brightness": light on the floor, from 0.5 (dim indoor) to 1.0 (bright daylight),
"shadow": the direction in which objects cast shadows on the ground, as seen in the image: "left", "right", "toward" (toward the camera), "away", or "none" when there are no clear shadows,
"place": two to four Hebrew words naming the space.`;
