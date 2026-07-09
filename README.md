A minimal, fully client-side image compressor — reduce file sizes without ever uploading your images anywhere.

🔮 Project 6/30 | 30-day utility project challenge

## 🚀 Key Features

- **Drag-and-Drop Upload**: Add one or multiple images at once.
- **Quality Slider**: Adjust compression level (0-100%) with a live size preview.
- **Before/After Comparison**: See original vs. compressed size and % reduction instantly.
- **Format Conversion**: Optionally convert PNG → WebP/JPEG for extra savings.
- **Batch Processing**: Compress multiple images in one go, each with its own progress indicator.
- **Bulk Download**: Download individual images or all as a ZIP.
- **100% Client-Side**: No backend, no API keys, no image uploads — everything runs locally.

## 🛠️ Technology Stack

- **Compression Engine**: HTML5 Canvas API (`toBlob()` with quality param) / browser-image-compression
- **Bulk Download**: JSZip
- **Markup & Logic**: Vanilla HTML/JS
- **Styling**: Vanilla CSS (dark cinematic aesthetic)

## 💻 Local Installation & Setup

1. Clone the repository
```bash
git clone https://github.com/Dev323-bit/[repo-name].git
cd [repo-name]
```

2. Open `index.html` in your browser

No build step required — everything runs client-side.

## 🛡️ Privacy

All compression happens within your browser tab's sandboxed memory using the Canvas API. No image is ever sent over the network. The moment you close the tab, everything is cleared.



## 📌 Notes

Ideal for shrinking photos before uploading them elsewhere, optimizing images for web use, or reducing storage without quality surprises.
