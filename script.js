document.addEventListener('DOMContentLoaded', () => {
    const searchForm = document.getElementById('search-form');
    const symbolInput = document.getElementById('symbol-input');
    const searchButton = document.getElementById('search-button');
    const loader = document.getElementById('loader');
    const errorCard = document.getElementById('error-card');
    const resultsSection = document.getElementById('results-section');
    
    // UI elements to update
    const stockName = document.getElementById('stock-name');
    const stockSymbol = document.getElementById('stock-symbol');
    const stockExchange = document.getElementById('stock-exchange');
    const stockPrice = document.getElementById('stock-price');
    const stockCurrency = document.getElementById('stock-currency');
    const stockChange = document.getElementById('stock-change');
    const latestDivAmount = document.getElementById('latest-div-amount');
    const latestDivCurrency = document.getElementById('latest-div-currency');
    const dividendRows = document.getElementById('dividend-rows');

    const TMX_GRAPHQL_URL = 'https://app-money.tmx.com/graphql';

    // Handle Quick Search tags
    const tags = document.querySelectorAll('.tag');
    tags.forEach(tag => {
        tag.addEventListener('click', () => {
            const symbol = tag.getAttribute('data-symbol');
            symbolInput.value = symbol;
            performSearch(symbol);
        });
    });

    // Handle Form submission
    searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const symbol = symbolInput.value.trim();
        if (symbol) {
            performSearch(symbol);
        }
    });

    async function performSearch(symbol) {
        showState('loading');
        
        const cleanSymbol = symbol.trim().toUpperCase();
        
        // Build the combined GraphQL query to get both Quote and Dividend History directly
        const query_body = {
            "operationName": "getCompanyDividendAndQuote",
            "variables": {
                "symbol": cleanSymbol,
                "page": 1,
                "batch": 2, // We only need the latest 2 rows
                "locale": "en"
            },
            "query": `
            query getCompanyDividendAndQuote($symbol: String!, $page: Int, $batch: Int, $locale: String) {
              getQuoteBySymbol(symbol: $symbol, locale: $locale) {
                symbol
                name
                price
                percentChange
                exchangeName
              }
              dividendHistory: getDividendsForSymbol(
                symbol: $symbol
                page: $page
                batch: $batch
              ) {
                dividends {
                  exDate
                  amount
                  currency
                  payableDate
                  declarationDate
                  recordDate
                }
              }
            }
            `
        };

        try {
            const response = await fetch(TMX_GRAPHQL_URL, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    'locale': 'en'
                },
                body: JSON.stringify(query_body)
            });
            
            const res_data = await response.json();
            
            if (res_data.errors && res_data.errors.length > 0) {
                throw new Error(res_data.errors[0].message || 'GraphQL error occurred.');
            }
            
            const data = res_data.data || {};
            const quote = data.getQuoteBySymbol;
            const div_history = data.dividendHistory;
            
            if (!quote) {
                throw new Error(`Symbol '${cleanSymbol}' not found on TMX Money.`);
            }
            
            const dividends = div_history ? (div_history.dividends || []) : [];
            
            renderResults({
                symbol: quote.symbol,
                name: quote.name,
                price: quote.price,
                percentChange: quote.percentChange,
                exchange: quote.exchangeName,
                dividends: dividends
            });
            
            showState('results');
        } catch (error) {
            console.error('Error fetching dividend data:', error);
            showError(error.message);
            showState('error');
        }
    }

    function showState(state) {
        loader.classList.add('hidden');
        errorCard.classList.add('hidden');
        resultsSection.classList.add('hidden');
        
        if (state === 'loading') {
            loader.classList.remove('hidden');
            searchButton.disabled = true;
            symbolInput.disabled = true;
        } else {
            searchButton.disabled = false;
            symbolInput.disabled = false;
            
            if (state === 'results') {
                resultsSection.classList.remove('hidden');
            } else if (state === 'error') {
                errorCard.classList.remove('hidden');
            }
        }
    }

    function showError(message) {
        const errorTitle = document.getElementById('error-title');
        const errorMessage = document.getElementById('error-message');
        
        errorTitle.textContent = 'Query Failed';
        errorMessage.textContent = message || 'We could not retrieve dividend data for the symbol you specified.';
    }

    function renderResults(data) {
        // Stock Header Details
        stockName.textContent = data.name || 'Unknown Company';
        stockSymbol.textContent = data.symbol;
        stockExchange.textContent = data.exchange || 'Toronto Stock Exchange';
        
        // Price details
        const price = data.price;
        stockPrice.textContent = price !== null && price !== undefined ? `$${price.toFixed(2)}` : 'N/A';
        
        // Change Percent details
        const change = data.percentChange;
        if (change !== null && change !== undefined) {
            stockChange.textContent = `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`;
            stockChange.className = `price-change ${change >= 0 ? 'positive' : 'negative'}`;
            stockChange.style.display = 'inline-block';
        } else {
            stockChange.style.display = 'none';
        }

        // Dividends
        const dividends = data.dividends || [];
        
        if (dividends.length > 0) {
            const currency = dividends[0].currency || 'CAD';
            
            latestDivAmount.textContent = `$${dividends[0].amount.toFixed(4)}`;
            latestDivCurrency.textContent = currency;
            stockCurrency.textContent = currency;

            // Render Table Rows (up to latest 2 items)
            dividendRows.innerHTML = '';
            const rowsToDisplay = dividends.slice(0, 2);
            
            rowsToDisplay.forEach(div => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>${formatDate(div.exDate)}</strong></td>
                    <td>$${div.amount ? div.amount.toFixed(4) : 'N/A'}</td>
                    <td><span class="badge">${div.currency || 'CAD'}</span></td>
                    <td>${formatDate(div.declarationDate)}</td>
                    <td>${formatDate(div.recordDate)}</td>
                    <td>${formatDate(div.payableDate)}</td>
                `;
                dividendRows.appendChild(tr);
            });
        } else {
            latestDivAmount.textContent = 'No Payouts';
            latestDivCurrency.textContent = 'N/A';
            stockCurrency.textContent = 'N/A';
            
            dividendRows.innerHTML = `
                <tr>
                    <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 2rem;">
                        No dividend history records found for this symbol.
                    </td>
                </tr>
            `;
        }
    }

    // Format date string to a cleaner version (e.g. "Jun. 30, 2026")
    function formatDate(dateStr) {
        if (!dateStr) return '-';
        try {
            const date = new Date(dateStr + 'T00:00:00');
            if (isNaN(date.getTime())) return dateStr;
            
            const options = { year: 'numeric', month: 'short', day: 'numeric' };
            return date.toLocaleDateString('en-US', options);
        } catch (e) {
            return dateStr;
        }
    }
});
