// Batches painted strokes into instanced meshes so the slice does not spawn one actor per stroke.

#include "WarriorKings/WarriorKingsStrokeBatch.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsStrokeBatch)

AWarriorKingsStrokeBatch::AWarriorKingsStrokeBatch()
{
	PrimaryActorTick.bCanEverTick = false;
	USceneComponent* Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	SetRootComponent(Root);
	BaseMaterial = nullptr;
}

void AWarriorKingsStrokeBatch::AddStroke(UStaticMesh* Mesh, const FTransform& WorldTransform, const FLinearColor& Color)
{
	if (Mesh == nullptr)
	{
		return;
	}

	if (UInstancedStaticMeshComponent* Group = FindOrAddGroup(Mesh, Color))
	{
		Group->AddInstance(WorldTransform, true);
	}
}

UInstancedStaticMeshComponent* AWarriorKingsStrokeBatch::FindOrAddGroup(UStaticMesh* Mesh, const FLinearColor& Color)
{
	const int32 Key = Quantize(Color) ^ (Mesh == nullptr ? 0 : GetTypeHash(Mesh->GetFName()));
	if (TObjectPtr<UInstancedStaticMeshComponent>* Existing = Groups.Find(Key))
	{
		return Existing->Get();
	}

	UInstancedStaticMeshComponent* Group = NewObject<UInstancedStaticMeshComponent>(this);
	Group->SetupAttachment(GetRootComponent());
	Group->SetMobility(EComponentMobility::Movable);
	Group->SetStaticMesh(Mesh);
	Group->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Group->SetCastShadow(false);
	Group->RegisterComponent();

	if (BaseMaterial == nullptr)
	{
		BaseMaterial = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	}
	if (BaseMaterial != nullptr)
	{
		if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(BaseMaterial, this))
		{
			Mid->SetVectorParameterValue(TEXT("Color"), Color);
			Mid->SetVectorParameterValue(TEXT("BaseColor"), Color);
			Group->SetMaterial(0, Mid);
		}
	}

	Groups.Add(Key, Group);
	return Group;
}

int32 AWarriorKingsStrokeBatch::Quantize(const FLinearColor& Color)
{
	const int32 R = FMath::Clamp(FMath::RoundToInt(Color.R * 12.0f), 0, 12);
	const int32 G = FMath::Clamp(FMath::RoundToInt(Color.G * 12.0f), 0, 12);
	const int32 B = FMath::Clamp(FMath::RoundToInt(Color.B * 12.0f), 0, 12);
	return (R << 16) | (G << 8) | B;
}
