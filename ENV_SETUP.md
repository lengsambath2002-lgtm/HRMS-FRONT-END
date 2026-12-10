# Environment Variables Setup

## Company LAN Configuration

To configure the company LAN IP for attendance access control:

### 1. Create Environment File

Create a `.env.local` file in the project root:

```bash
# Company LAN IP for attendance access control
NEXT_PUBLIC_COMPANY_LAN=YOUR_COMPANY_IP_HERE
```

### 2. Set Your Company IP

Replace `YOUR_COMPANY_IP_HERE` with your actual company IP address.

### 3. Restart Development Server

```bash
npm run dev
```

## Security Notes

- ⚠️ **Never commit** `.env.local` or any file containing real IP addresses
- ✅ The `.gitignore` file already protects these files from being pushed
- 🔒 Keep your company IP address private and secure

## Production Deployment

For production, set the environment variable directly on your server:

```bash
NEXT_PUBLIC_COMPANY_LAN=your_company_ip_here
```

## How It Works

- The system checks the user's public IP address
- If it matches the company LAN IP, the "Check Attendance" button is shown
- If it doesn't match, the button is hidden (internet users cannot access attendance)
