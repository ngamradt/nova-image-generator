I want to create a simple CLI in Node.js which can generate an image from AWS Bedrock Stable Image Ultra model (using AWS SDKs) and then write the image out to a specific local directory.  The following are additional requirements:

1. The CLI should be able to take an argument which is a Markdown file.
2. The Markdown file is a set of instructions for the Stable Image Ultra image generation model.
3. As for additional arguments, please examine the options available to use with the Stable Image Ultra image generation model and make suggestions as to other potentially useful arguments we would want to pass.
4. Structure the repository in a way that follows Node.js best practices.
5. Keep the number of Node.js libraries to a minimum to reduce dependencies.