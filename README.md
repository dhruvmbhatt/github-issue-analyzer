# GitHub Issue Analyzer

A backend service that fetches GitHub issues, caches them locally in SQLite, and analyzes them using Claude LLM.

## Features

- **Issue Scanning**: Fetch all open issues from any public GitHub repository
- **Local Caching**: Store issues in SQLite for fast retrieval
- **LLM Analysis**: Use natural language prompts to analyze cached issues with Claude

## Storage Choice: SQLite

I chose **SQLite** for the following reasons:

### Why SQLite?

1. **Persistence**: Data survives server restarts (unlike in-memory storage)
2. **Performance**: Fast queries with indexing support
3. **Queryability**: Can filter by repo, date ranges, and other criteria using SQL
4. **Zero Configuration**: No separate database server needed - just one file
5. **Production Ready**: Suitable for deployment scenarios, handles concurrent reads well
6. **Easy Inspection**: Can open the `.db` file with any SQLite client to inspect data
7. **Reliability**: ACID compliant, handles crashes gracefully

### Trade-offs Considered

- **In-memory storage**: Faster for reads/writes but data is lost on restart. Not suitable for a service that should maintain state.
- **JSON file storage**: Simple to implement but:
  - Very slow for large datasets (must read/parse entire file)
  - No indexing or efficient querying
  - Concurrent access issues
  - File corruption risk
- **SQLite**: Best balance of speed, durability, and usability for this use case

## Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Anthropic API key ([Get one here](https://console.anthropic.com/))

## Setup

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/github-issue-analyzer.git
cd github-issue-analyzer
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the root directory:

```bash
cp .env.example .env
```

Then edit `.env` and add your Anthropic API key:

```
ANTHROPIC_API_KEY=sk-ant-your-actual-key-here
PORT=3000
```

### 4. Start the Server

```bash
npm start
```

You should see:
```
🚀 Server running on port 3000
📡 Endpoints available:
   POST http://localhost:3000/scan
   POST http://localhost:3000/analyze
   GET  http://localhost:3000/health
```

## API Usage

### 1. Scan a Repository

Fetch and cache all open issues from a GitHub repository.

**Endpoint**: `POST /scan`

**Request**:
```bash
curl -X POST http://localhost:3000/scan \
  -H "Content-Type: application/json" \
  -d '{"repo": "facebook/react"}'
```

**Response**:
```json
{
  "repo": "facebook/react",
  "issues_fetched": 42,
  "cached_successfully": true
}
```

**What it does**:
- Fetches all open issues from GitHub API
- Filters out pull requests (only stores issues)
- Clears any previously cached issues for this repo
- Stores issues in SQLite database

### 2. Analyze Cached Issues

Analyze cached issues using a natural language prompt.

**Endpoint**: `POST /analyze`

**Request**:
```bash
curl -X POST http://localhost:3000/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "repo": "facebook/react",
    "prompt": "What are the main themes across these issues? What should maintainers prioritize?"
  }'
```

**Response**:
```json
{
  "analysis": "Based on the issues, I can identify several key themes:\n\n1. Performance optimization requests...\n2. Documentation improvements...\n..."
}
```

**What it does**:
- Retrieves cached issues from SQLite
- Formats them for Claude
- Sends to Claude API with your prompt
- Returns Claude's analysis

### 3. Health Check

Check if the server is running.

**Endpoint**: `GET /health`

**Request**:
```bash
curl http://localhost:3000/health
```

**Response**:
```json
{
  "status": "ok",
  "timestamp": "2026-01-20T10:30:00.000Z"
}
```

## Example Analysis Prompts

Here are some effective prompts to use with the `/analyze` endpoint:

- `"Summarize the most critical bugs and their impact"`
- `"What features are users requesting most frequently?"`
- `"Identify all issues related to performance or speed"`
- `"Which issues should be prioritized for the next release and why?"`
- `"Find common pain points and complaints across all issues"`
- `"Categorize these issues by type (bug, feature request, documentation, etc.)"`
- `"What patterns or trends do you see in these issues?"`
- `"Identify any security-related concerns"`
- `"Which issues have been open the longest and are they still relevant?"`

## Error Handling

The service handles various error cases:

- **Invalid repo format**: Returns 400 with error message
- **GitHub API errors**: Returns 500 with details (rate limits, 404s, etc.)
- **No cached issues**: Returns 404 suggesting to run `/scan` first
- **Missing required fields**: Returns 400 with validation error
- **LLM API failures**: Returns 500 with error details
- **Database errors**: Logged and returned as 500 errors

## Project Structure

```
github-issue-analyzer/
├── server.js          # Main application code
├── package.json       # Dependencies and scripts
├── .env.example       # Environment variables template
├── .env               # Your API keys (not committed to git)
├── .gitignore         # Git ignore rules
├── issues.db          # SQLite database (created automatically)
└── README.md          # This file
```

## Technologies Used

- **Express.js**: Web framework for REST API
- **SQLite3**: Embedded database for local caching
- **Axios**: HTTP client for GitHub API requests
- **Anthropic SDK**: Official SDK for Claude API
- **dotenv**: Environment variable management

## AI Prompts Used During Development

Below is a comprehensive list of prompts I used while building this project:

### Design & Architecture Prompts

1. "Design a Node.js REST API with two endpoints: one to fetch GitHub issues and cache them locally, another to analyze them with an LLM. What's the best architecture?"

2. "Compare SQLite vs JSON file vs in-memory storage for caching GitHub issues. Consider persistence, performance, queryability, and production readiness."

3. "What's the best way to structure an Express.js application that interacts with both GitHub API and Anthropic Claude API?"

### Implementation Prompts

4. "Write an Express.js endpoint that fetches all open issues from a GitHub repository using their REST API v3. Include error handling."

5. "Create a SQLite schema for storing GitHub issues with these fields: id, repo, title, body, html_url, created_at. Include indexes."

6. "How do I use the sqlite3 npm package with async/await and promises in Node.js? Show example code for inserting multiple rows."

7. "Write code to call the Anthropic Claude API in Node.js using the official SDK. Show how to handle the response."

8. "How do I properly initialize and manage a SQLite database connection in Express.js that persists across requests?"

### LLM Request Construction Prompts

9. "Format a list of GitHub issues into a clear, structured prompt for Claude that includes titles, bodies, URLs, and creation dates."

10. "Write a system prompt that helps Claude analyze GitHub issues effectively and provide actionable insights about themes, priorities, and recommendations."

11. "How should I handle large datasets of issues when sending to Claude? What's the token limit and how do I chunk if needed?"

12. "What's the best way to combine user prompts with structured data (GitHub issues) in a Claude API request?"

### Error Handling & Edge Cases

13. "Add comprehensive error handling for: repo not found, no cached issues, LLM API failures, database errors, GitHub rate limiting."

14. "How do I validate Express.js request bodies to ensure required fields like 'repo' and 'prompt' are present?"

15. "What's the best way to handle GitHub API rate limiting in a Node.js application?"

16. "How do I filter out pull requests from GitHub issues API response? The API returns both."

### Database & Caching Prompts

17. "Write a SQL query to delete all existing issues for a repo before inserting new ones, to keep the cache fresh."

18. "How do I create indexes in SQLite to make queries by repo name faster?"

19. "What's the best practice for handling SQLite connection errors and ensuring the database is initialized before handling requests?"

### Testing & Debugging Prompts

20. "Create example curl commands to test the /scan and /analyze endpoints with realistic data."

21. "Why might SQLite return an empty array even after successfully inserting rows? Debug this issue."

22. "Add console logging to track: issues fetched from GitHub, number cached to database, LLM response time."

23. "How do I test if my Express endpoints are working correctly without a UI?"

### Deployment & Production Prompts

24. "What should go in .gitignore for a Node.js project with SQLite and environment variables?"

25. "Write a comprehensive README with setup instructions, API documentation, and examples for a GitHub repository."

26. "What environment variables should be configurable in a production Node.js app?"

## Limitations & Future Improvements

Current limitations:
- Fetches only the first 100 issues (GitHub API pagination not implemented)
- No authentication for the service endpoints
- Context window limits for very large issue sets
- No caching of LLM responses

Potential improvements:
- Add pagination to fetch all issues
- Implement authentication/API keys
- Add intelligent chunking for large issue sets
- Cache LLM analysis results
- Add filtering options (by label, date range, etc.)
- Web UI for easier interaction
- Background job processing for large repos

## Testing the Service

### Quick Test Flow

1. **Start the server**:
   ```bash
   npm start
   ```

2. **Scan a small repo** (for testing):
   ```bash
   curl -X POST http://localhost:3000/scan \
     -H "Content-Type: application/json" \
     -d '{"repo": "expressjs/express"}'
   ```

3. **Analyze the issues**:
   ```bash
   curl -X POST http://localhost:3000/analyze \
     -H "Content-Type: application/json" \
     -d '{
       "repo": "expressjs/express",
       "prompt": "Summarize the top 3 most important issues"
     }'
   ```

## License

MIT

## Contributing

Feel free to open issues or submit pull requests!

## Contact

For questions or feedback, please open an issue on GitHub.
