# Attendly - attendance PDF analyzer

A private, static website that reads detailed college attendance PDFs in the browser. Nothing is uploaded to a server.

## Open it

Open `index.html` in a modern browser while connected to the internet. The only network request is to load PDF.js, the PDF-reading library; the attendance file itself stays on the device.

For local development, serve this folder with any basic static server, then visit its local address.

## What it calculates

- Every subject detected in the detailed row log
- Lectures held (all rows, including rows marked Not Updated)
- Present and Absent counts
- Pending/unupdated count
- Attendance percentage: Present / (Present + Absent)
- Additional lectures you can miss while remaining at or above 80% attendance

The parser removes attached class/batch labels such as `T5 7047` or `P5 7047`, so theory and practical entries with the same course name are shown together. “Not Updated” rows stay visible but do not affect the percentage until the college records their final status.

## Supported report structure

This version is built around text-based exports where each attendance row has this information in order: serial number, course name, class/batch code, date, start time, end time, and status. It supports the P/A/E/L/NU labels used in the supplied NMIMS report, plus their expanded English forms.

The missed-lecture allowance uses only finalized Present and Absent rows; it excludes Not Updated rows until they receive a final status. Scanned image-only PDFs need OCR before this analyzer can read them.
