# Third-party files

- `gsap.min.js`: GSAP 3.15.1 core, copied unchanged from the official npm package `gsap@3.15.1`
  (repository github.com/greensock/GSAP, publisher GreenSock / Webflow). npm integrity
  `sha512-63yjWRFWj3QRP1UOuD8kcidCcy3nxb1mMRpwHr/xJRvPfm9GtWOXFAYUiL0ro1fgPq2nY53LR+98pAgy9BumBg==`.
  Licence: GSAP Standard "No Charge" License (https://gsap.com/standard-license), which allows
  commercial use on websites. Keep the licence header in the file.
  To update: `npm pack gsap@<version>`, check the integrity, copy `package/dist/gsap.min.js` here.

- `lenis.min.js` and `lenis.css`: Lenis 1.3.30 smooth scrolling, copied unchanged from the official npm
  package `lenis@1.3.30` (repository github.com/darkroomengineering/lenis, by darkroom.engineering).
  npm integrity `sha512-RrYCD1E2Nzyy5dk70yxDCz7DMTLvAixy/dk4XA4XNJD4rHrDzmNVM5xsMydDVUJb78dDCnKHOyX5fPBYZkMLMw==`.
  Licence: MIT, which allows commercial use. To update: `npm pack lenis@<version>`, check the
  integrity, copy `package/dist/lenis.min.js` and `package/dist/lenis.css` here.

- `qrcode.js`: qrcode-generator 1.4.4 by Kazuhiko Arase, copied unchanged from the official npm package
  `qrcode-generator@1.4.4` (repository github.com/kazuhikoarase/qrcode-generator). npm integrity
  `sha512-HM7yY8O2ilqhmULxGMpcHSF1EhJJ9yBj8gvDEuZ6M+KGJ0YY2hKpnXvRD+hZPLrDVck3ExIGhmPtSdcjC+guuw==`.
  Licence: MIT, which allows commercial use. Draws the QR code on the gate pass in the browser, so no
  pass number is sent to any outside service. To update: `npm pack qrcode-generator@<version>`, check
  the integrity, copy `package/qrcode.js` here.
