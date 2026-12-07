module.exports = {
  istanbulReporter: ["html", "lcov", "text"],
  // les mocks et les interfaces ne sont pas du code du projet
  skipFiles: ["mocks", "interfaces"],
};
