import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { classificarSite, desembrulhar, lerCandidatos, lerCsv, paraCandidato } from "./maps.ts";

test("lerCsv lida com BOM, aspas e vírgula dentro do campo", () => {
  const [l] = lerCsv('﻿title,address,review_rating\r\n"Nexo","Av. X, 473 - Fortaleza",5\r\n');
  expect(l).toEqual({ title: "Nexo", address: "Av. X, 473 - Fortaleza", review_rating: "5" });
});

test("desembrulha o link do Instagram e classifica o site", () => {
  expect(desembrulhar("https://l.instagram.com/?u=https://schedweb.com.br/exemplo&e=x")).toBe("https://schedweb.com.br/exemplo");
  expect(classificarSite("").sinal).toBe("sem site");
  expect(classificarSite("http://wa.me/5585999990000").plataforma).toBe("WhatsApp");
  expect(classificarSite("https://exemplo.ueniweb.com/").sinal).toBe("link sem site próprio");
  expect(classificarSite("https://clinicaexemplo.com.br").sinal).toBe("site próprio");
});

test("@ vem da ficha quando ela aponta pro Instagram e ignora @ de plataforma", () => {
  const base = { title: "T", phone: "", website: "", review_rating: "5", review_count: "30", instagram: "" };
  expect(paraCandidato({ ...base, website: "https://www.instagram.com/barbeariaexemplo?igshid=1" }).instagram).toBe("@barbeariaexemplo");
  expect(paraCandidato({ ...base, website: "http://x.booksy.com/", instagram: "https://instagram.com/booksybiz" }).instagram).toBe("");
  expect(paraCandidato({ ...base, instagram: "https://instagram.com/whatsapp" }).instagram).toBe("");
});

test("lê o par de coordenadas do CSV completo e preserva o CSV antigo", async () => {
  const arquivo = fileURLToPath(new URL("./fixtures/maps-coordenadas.csv", import.meta.url));
  const [comLocal, ...semLocal] = await lerCandidatos(arquivo);
  expect(comLocal).toMatchObject({ nome: "Clínica Exemplo", lat: -3.7319, lng: -38.5267 });
  const [antigo] = lerCsv("title,address\nAntigo,Centro");
  for (const c of [...semLocal, paraCandidato(antigo)]) {
    expect(c).not.toHaveProperty("lat");
    expect(c).not.toHaveProperty("lng");
  }
});
