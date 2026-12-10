#!/bin/bash

# Stop the running forever process (if any)
echo "Stopping existing forever process..."
npx forever stop bizweb_lms || true

# Build the Next.js app
echo "Building the app..."
npm run build

# Start the app in the background with forever
echo "Starting the app with forever on port 3400..."
npx forever start -a -l forever.log -o out.log -e err.log --uid bizweb_lms node_modules/.bin/next start -p 3400

echo "Done. Check forever.log, out.log, and err.log for logs." 