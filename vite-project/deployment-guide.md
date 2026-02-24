# Deploying Cephalyzer to www.cephalyzer.com

## Step 1: Deploy to Vercel (Do this now)

Run this command and follow the prompts:
```bash
vercel
```

When prompted:
1. **Set up and deploy?** → Yes
2. **Which scope?** → Select your account
3. **Link to existing project?** → No
4. **What's your project's name?** → cephalyzer
5. **In which directory is your code?** → ./ (press Enter)
6. **Want to override settings?** → No

After deployment, you'll get a URL like: https://cephalyzer-xxx.vercel.app

## Step 2: Add Custom Domain in Vercel

After deployment completes:
```bash
vercel domains add cephalyzer.com
vercel domains add www.cephalyzer.com
```

Or do it in the dashboard:
1. Go to https://vercel.com/dashboard
2. Click on your "cephalyzer" project
3. Go to Settings → Domains
4. Add both:
   - cephalyzer.com
   - www.cephalyzer.com

## Step 3: Configure DNS in Namecheap

1. Log in to Namecheap
2. Go to Domain List → Manage (for cephalyzer.com)
3. Click on "Advanced DNS" tab
4. Delete any existing records (parking page records)
5. Add these DNS records:

| Type | Host | Value | TTL |
|------|------|-------|-----|
| A | @ | 76.76.21.21 | Automatic |
| CNAME | www | csl.vercel-dns.com | Automatic |

**Important**: Use exactly these values:
- A record for root domain: 76.76.21.21
- CNAME for www: csl.vercel-dns.com

## Step 4: Wait for DNS Propagation

- Usually takes 5-30 minutes
- Maximum 48 hours (rare)
- You can check status at: https://www.whatsmydns.net/#A/cephalyzer.com

## Step 5: Verify in Vercel

Check domain status:
```bash
vercel domains inspect cephalyzer.com
```

Or in dashboard:
- Green checkmark = Connected
- SSL certificate will be auto-provisioned

## Troubleshooting

### If domain doesn't connect:
1. Double-check DNS records in Namecheap
2. Make sure no proxy/forwarding is enabled
3. Wait a bit longer (DNS can be slow)

### To check current DNS:
```bash
nslookup cephalyzer.com
nslookup www.cephalyzer.com
```

### To force redeploy:
```bash
vercel --prod
```

## Your Live URLs Will Be:
- https://cephalyzer.com
- https://www.cephalyzer.com

Both will work with automatic HTTPS!