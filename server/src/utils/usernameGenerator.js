const crypto = require("crypto");

const adjectives = [
  "Mobile",
  "Quiet",
  "Brave",
  "Lucky",
  "Clever",
  "Rapid",
  "Silent",
  "Cosmic",
  "Happy",
  "Bold",
];
const nouns = [
  "Extension",
  "Falcon",
  "Pixel",
  "Otter",
  "Comet",
  "Panda",
  "Signal",
  "Cactus",
  "Ninja",
  "Rocket",
];

const pick = (list) => list[crypto.randomInt(list.length)];

const randomUsername = () =>
  `${pick(adjectives)}_${pick(nouns)}_${crypto.randomInt(1000)}`;

module.exports = randomUsername;
