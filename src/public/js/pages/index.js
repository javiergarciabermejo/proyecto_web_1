SR.ready(function (u) {
  var $ = SR.$;
  function render() {
    $("#freeCount").textContent = SR.freeNowCount();
    $("#todayCount").textContent = SR.todayBookings();
    var rooms = SR.db.rooms.filter(function (r) { return r.active; });
    var hero = SR.db.rooms.filter(function (r) { return r.name === "Sala 1.03"; })[0] || rooms[0];
    if (hero) { $("#heroImg").innerHTML = SR.roomImg(hero); }
    // primero las que están libres ahora
    var top = rooms.slice().sort(function (a, b) { return (SR.nowStatus(a) === "libre" ? 0 : 1) - (SR.nowStatus(b) === "libre" ? 0 : 1); }).slice(0, 4);
    $("#nowGrid").innerHTML = top.map(SR.roomCard).join("");
  }
  var cta = $("#cta2");
  if (u) {
    if (u.role === "estudiante") { cta.textContent = "Mis reservas"; cta.setAttribute("href", "/mis-reservas"); }
    else { cta.classList.add("hidden"); }
  }
  render();
  SR.onChange(render);              // tiempo real: otra persona reserva y se actualiza
  setInterval(render, 60000);       // al cambiar de hora cambia el estado "libre ahora"
});
