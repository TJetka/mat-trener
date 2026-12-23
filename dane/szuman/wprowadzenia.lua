-- Typeset the same authored introductions and examples used by the app.
require("lualibs")
local names = utilities.json.load("tematy.json")
local guides = utilities.json.load("wprowadzenia.json")
local topics = {}
for key in pairs(names) do topics[#topics + 1] = key end
table.sort(topics, function(a, b) return names[a] < names[b] end)

-- Literal text from JSON has no TeX command or alignment characters.
local function words(value) tex.sprint(-2, value) end

for _, key in ipairs(topics) do
  local guide = guides[key]
  tex.sprint("\\begin{minipage}{\\linewidth}\\subsection*{")
  words(names[key])
  tex.sprint("}")
  words(guide.intro)
  for i, example in ipairs(guide.examples) do
    tex.sprint("\\par\\smallskip\\textbf{")
    words(#guide.examples == 1 and "Przykład." or ("Przykład " .. i .. "."))
    tex.sprint("}\\enspace ")
    words(example.question)
    tex.sprint("\\par\\textit{Rozwiązanie.}\\enspace ")
    words(example.solution)
    if example.grid then
      tex.sprint("\\par\\smallskip\\begin{tabular}{|" .. string.rep("c|", #example.grid.rows[1]) .. "}\\hline ")
      for _, row in ipairs(example.grid.rows) do
        for column, cell in ipairs(row) do
          if column > 1 then tex.sprint("&") end
          words(cell)
        end
        tex.sprint("\\\\\\hline ")
      end
      tex.sprint("\\end{tabular}\\par ")
      words(example.grid.caption)
    end
  end
  tex.sprint("\\end{minipage}\\par\\medskip ")
end
