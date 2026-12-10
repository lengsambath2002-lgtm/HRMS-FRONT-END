#!/bin/bash
# server-deploy.sh - Build and deploy directly on the server

# Configuration - Change these variables
SERVER_USER="ksgr"
SERVER_IP="192.168.178.128"
SERVER_PATH="/var/www/html/bizweb_lms"
IMAGE_NAME="hrms-web-app"
CONTAINER_NAME="hrms-container"
PORT="3400"

# Optional environment variables for your app
ENV_VARS="-e NODE_ENV=development"
# Add more environment variables as needed
# ENV_VARS="$ENV_VARS -e DATABASE_URL=your_db_url -e SECRET_KEY=your_secret"

# Load environment variables from .env.deploy file if it exists
if [ -f .env.deploy ]; then
  source .env.deploy
  echo "Loaded configuration from .env.deploy file"
fi

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function for printing status
status() {
  echo -e "${YELLOW}[DEPLOY]${NC} $1"
}
# Start deployment
status "Starting deployment process..."

# Create deployment archive
status "Creating deployment archive..."
DEPLOY_ARCHIVE="deployment.tar.gz"
# tar -czf $DEPLOY_ARCHIVE --exclude="node_modules" --exclude=".git" .
tar -czf $DEPLOY_ARCHIVE --exclude="node_modules" --exclude=".git" --exclude="$DEPLOY_ARCHIVE" .


# Check if archive was created successfully
if [ $? -ne 0 ]; then
  status "Error: Failed to create deployment archive. Exiting."
  exit 1
fi

# Transfer the archive to the server
status "Transferring source code to server..."
scp "$DEPLOY_ARCHIVE" $SERVER_USER@$SERVER_IP:$SERVER_PATH

# Check if transfer was successful
if [ $? -ne 0 ]; then
  status "Error: Failed to transfer deployment archive. Exiting."
  exit 1
fi

# SSH into the server and perform deployment
status "Building and deploying on the server..."
ssh $SERVER_USER@$SERVER_IP << EOF
  cd $SERVER_PATH
  # Extract the deployment archive
  echo "Extracting deployment archive..."
  tar -xzf $DEPLOY_ARCHIVE
  
  # Build the Docker image directly on the server
  echo "Building Docker image on server..."
  docker build -t $IMAGE_NAME:latest .
  
  # Check if the container is already running
  if docker ps -q --filter "name=$CONTAINER_NAME" | grep -q .; then
    echo "Stopping existing container..."
    docker stop $CONTAINER_NAME
    docker rm $CONTAINER_NAME
  fi
  
  # Run the new container
  echo "Starting new container..."
  docker run -d -p $PORT:$PORT $ENV_VARS --restart=always --name $CONTAINER_NAME $IMAGE_NAME:latest
  
  # Check if the container started successfully
  if docker ps -q --filter "name=$CONTAINER_NAME" | grep -q .; then
    echo "Container started successfully!"
  else
    echo "Error: Container failed to start. Checking logs..."
    docker logs $CONTAINER_NAME
    exit 1
  fi
  
  # Clean up
  rm -f $DEPLOY_ARCHIVE
  # Show running containers
  echo "Current running containers:"
  docker ps
EOF

# Check if deployment was successful
if [ $? -ne 0 ]; then
  status "Error: Deployment failed. Check the server logs."
  exit 1
fi

# Clean up local archive
status "Cleaning up..."
rm -f "$DEPLOY_ARCHIVE"

# Check server health
status "Checking server health..."
HTTP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://$SERVER_IP:$PORT || echo "Failed")

if [[ "$HTTP_STATUS" == "200" || "$HTTP_STATUS" == "301" || "$HTTP_STATUS" == "302" ]]; then
  status "Deployment completed successfully!"
  echo -e "${GREEN}✓ Your Next.js app is now running on http://${SERVER_IP}:${PORT}${NC}"
else
  status "Warning: Deployment completed, but the app might not be responding correctly."
  echo -e "${YELLOW}⚠ HTTP status: $HTTP_STATUS${NC}"
  echo -e "${YELLOW}⚠ You might want to check the logs using: ssh $SERVER_USER@$SERVER_IP 'docker logs $CONTAINER_NAME'${NC}"
fi
# Record deployment
echo "$(date): Deployed $IMAGE_NAME (server build)" >> deployment-history.log
