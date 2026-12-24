import {expect,it} from "vitest"
import {createElement} from "react"
import {render} from "@react-email/render"
it("renders HTML and plain text with the upgraded document parser",async()=>{
 const node=createElement("p",null,"Café 1 · ",createElement("strong",null,"St Albans"))
 expect(await render(node)).toContain("St Albans")
 expect((await render(node,{plainText:true})).toLowerCase()).toContain("st albans")
})
