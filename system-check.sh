#!/bin/bash
# system-check.sh - Check system configuration for upload limits

echo "🔍 Checking system configuration for upload limits..."
echo "=================================================="

# Check Nginx configuration
echo ""
echo "📋 1. Nginx Configuration:"
echo "Current client_max_body_size settings:"
nginx -T 2>/dev/null | grep -i "client_max_body_size" || echo "No client_max_body_size found in nginx config"

echo ""
echo "Current timeout settings:"
nginx -T 2>/dev/null | grep -E "(client_body_timeout|proxy_read_timeout|proxy_send_timeout)" || echo "No timeout settings found"

# Check disk space
echo ""
echo "💾 2. Disk Space:"
df -h /var/www/pixels.sriddha.com/backend/uploads/

# Check Node.js process limits
echo ""
echo "🔧 3. Node.js Process Info:"
if pgrep -f "node.*server.js" > /dev/null; then
    NODE_PID=$(pgrep -f "node.*server.js")
    echo "Node.js process found (PID: $NODE_PID)"
    echo "Memory usage:"
    ps -p $NODE_PID -o pid,ppid,cmd,%mem,%cpu --no-headers
else
    echo "Node.js process not found"
fi

# Check PM2 status if available
echo ""
echo "📊 4. PM2 Status:"
if command -v pm2 >/dev/null 2>&1; then
    pm2 status
    echo ""
    echo "PM2 Logs (last 20 lines):"
    pm2 logs --lines 20
else
    echo "PM2 not found"
fi

# Check upload directory permissions
echo ""
echo "📁 5. Upload Directory Permissions:"
ls -la /var/www/pixels.sriddha.com/backend/uploads/
echo ""
echo "Templates directory:"
ls -la /var/www/pixels.sriddha.com/backend/uploads/templates/ 2>/dev/null || echo "Templates directory doesn't exist"

# Check system limits
echo ""
echo "⚙️ 6. System Limits:"
echo "Max file size (ulimit -f): $(ulimit -f)"
echo "Max file descriptors (ulimit -n): $(ulimit -n)"
echo "Max processes (ulimit -u): $(ulimit -u)"
echo "Max memory (ulimit -v): $(ulimit -v)"

# Check available memory
echo ""
echo "💾 7. Memory Info:"
free -h

# Check nginx error logs for recent upload errors
echo ""
echo "📝 8. Recent Nginx Errors (last 50 lines):"
tail -50 /var/log/nginx/error.log | grep -E "(413|client_max_body_size|too large)" || echo "No recent upload-related errors found"

echo ""
echo "✅ System check completed!"
echo ""
echo "💡 If you see 413 errors, the issue is likely:"
echo "   1. Nginx client_max_body_size is too small"
echo "   2. Node.js express.json/urlencoded limits are too small"
echo "   3. Multer file size limits are too small"
echo ""
echo "🔧 Apply the configuration updates provided and restart services."