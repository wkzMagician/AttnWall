(function () {
  var status = document.getElementById('startup-status');
  var startup = document.getElementById('startup');
  var phase = 'script';
  var failed = false;
  function pending() {
    return startup && !startup.classList.contains('hidden');
  }
  function show(message) {
    if (pending() && status) status.textContent = message;
  }
  window.AttnWallStartup = {
    connecting: function () {
      phase = 'connection';
      if (!failed) show('应用已启动，正在连接服务器…');
    }
  };
  window.addEventListener('error', function (event) {
    if (!pending()) return;
    if (event.target && event.target.tagName === 'SCRIPT') {
      failed = true;
      show('应用脚本加载失败，请检查网络后重新加载。');
    } else if (event.message) {
      failed = true;
      show('应用启动时发生错误，请重新加载。');
    }
  }, true);
  window.addEventListener('unhandledrejection', function () {
    if (!pending()) return;
    failed = true;
    show('应用启动时发生错误，请重新加载。');
  });
  window.setTimeout(function () {
    if (failed) return;
    show(phase === 'script'
      ? '应用脚本尚未启动，请检查网络后重新加载。'
      : '服务器尚未响应，请检查连接后重新加载。');
  }, 10000);
  show('启动脚本已加载，正在加载应用代码…');
  // Let the browser paint the startup state before evaluating the app modules.
  window.setTimeout(function () {
    var script = document.createElement('script');
    script.type = 'module';
    script.src = '/app.js';
    document.body.appendChild(script);
  }, 150);
})();
