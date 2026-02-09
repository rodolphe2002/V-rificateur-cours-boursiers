'use strict';

// In-memory database for stock likes
const stockLikes = {};

// Function to anonymize IP for GDPR compliance
function anonymizeIP(ip) {
  if (!ip) return 'unknown';
  const parts = ip.split('.');
  if (parts.length === 4) {
    // Replace last octet with 0
    return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
  }
  // For IPv6 or other formats, hash the IP
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(ip).digest('hex').substring(0, 16);
}

// Function to fetch stock price from proxy
async function getStockPrice(stock) {
  try {
    const fetch = require('node-fetch');
    const response = await fetch(`https://stock-price-checker-proxy.freecodecamp.rocks/v1/stock/${stock}/quote`);
    const data = await response.json();
    return data.latestPrice || 0;
  } catch (error) {
    console.error('Error fetching stock price:', error);
    return 0;
  }
}

module.exports = function (app) {

  app.route('/api/stock-prices')
    .get(async function (req, res){
      try {
        const { stock, like } = req.query;
        const clientIP = req.ip || req.connection.remoteAddress || req.headers['x-forwarded-for'];
        const anonymizedIP = anonymizeIP(clientIP);
        
        // Handle single stock
        if (typeof stock === 'string') {
          const stockSymbol = stock.toUpperCase();
          const price = await getStockPrice(stockSymbol);
          
          // Initialize stock in database if not exists
          if (!stockLikes[stockSymbol]) {
            stockLikes[stockSymbol] = { likes: 0, ips: new Set() };
          }
          
          // Handle like functionality
          if (like === 'true') {
            if (!stockLikes[stockSymbol].ips.has(anonymizedIP)) {
              stockLikes[stockSymbol].likes++;
              stockLikes[stockSymbol].ips.add(anonymizedIP);
            }
          }
          
          return res.json({
            stockData: {
              stock: stockSymbol,
              price: price,
              likes: stockLikes[stockSymbol].likes
            }
          });
        }
        
        // Handle multiple stocks (array)
        if (Array.isArray(stock)) {
          const stockData = [];
          
          for (const stockSymbol of stock) {
            const symbol = stockSymbol.toUpperCase();
            const price = await getStockPrice(symbol);
            
            // Initialize stock in database if not exists
            if (!stockLikes[symbol]) {
              stockLikes[symbol] = { likes: 0, ips: new Set() };
            }
            
            // Handle like functionality
            if (like === 'true') {
              if (!stockLikes[symbol].ips.has(anonymizedIP)) {
                stockLikes[symbol].likes++;
                stockLikes[symbol].ips.add(anonymizedIP);
              }
            }
            
            stockData.push({
              stock: symbol,
              price: price,
              likes: stockLikes[symbol].likes
            });
          }

          // For 2-stock comparisons, always return rel_likes (FCC requirement)
          if (stockData.length === 2) {
            const relLikes1 = stockData[0].likes - stockData[1].likes;
            const relLikes2 = stockData[1].likes - stockData[0].likes;

            return res.json({
              stockData: [
                {
                  stock: stockData[0].stock,
                  price: stockData[0].price,
                  rel_likes: relLikes1
                },
                {
                  stock: stockData[1].stock,
                  price: stockData[1].price,
                  rel_likes: relLikes2
                }
              ]
            });
          }
          
          return res.json({ stockData });
        }
        
        // Invalid request
        return res.status(400).json({ error: 'Invalid stock parameter' });
        
      } catch (error) {
        console.error('API Error:', error);
        return res.status(500).json({ error: 'Internal server error' });
      }
    });
    
};
